import re
from decimal import Decimal
from django.db import transaction
from django.db.models import Q
from orders.models import AdminAlert, Customer, Order, OrderItem
from store.models import Category, Product, StoreSettings
from store.voice_parser import UNIT_SYNONYMS, convert_quantity
from .models import ChatMessage, ChatSession
from .parser import (
    extract_address,
    extract_payment_method,
    extract_phone,
    get_invalid_phone_reason,
    normalize_number_phrases,
    parse_customer_message,
)


def _product_card_dict(product: Product, currency: str):
    return {
        'id': product.id,
        'name': product.name,
        'category': product.category.name if product.category else None,
        'price': str(product.price) if product.price is not None else None,
        'unit': product.unit,
        'stock': float(product.stock),
        'in_stock': product.in_stock,
        'currency': currency,
    }


def _handle_enquiry(query: str, store: StoreSettings) -> dict:
    q = (query or '').lower()
    qs = Product.objects.select_related('category').prefetch_related('aliases').all()

    # Check if a specific category is mentioned
    matched_cat = None
    for cat in Category.objects.all():
        if cat.name.lower() in q or cat.slug.lower() in q:
            matched_cat = cat
            break

    if matched_cat:
        products = list(qs.filter(category=matched_cat))
        text = f"Here are the {matched_cat.name} items we have:"
    else:
        # Check if specific product(s) mentioned
        matched_products = []
        for p in qs:
            if p.name.lower() in q or any(a.text.lower() in q for a in p.aliases.all() if a.text):
                matched_products.append(p)
        if matched_products:
            products = matched_products
            text = "Here's what I found:"
        else:
            products = list(qs.filter(is_available=True)[:12])
            if not products:
                products = list(qs[:12])
            text = f"Here's what's available at {store.store_name} right now:"

    cards = [_product_card_dict(p, store.currency_symbol) for p in products]
    if not cards:
        return {'reply': "We don't have any matching products listed right now.", 'metadata': {}}
    return {
        'reply': text,
        'metadata': {'type': 'product_list', 'products': cards},
    }


def _find_similar_products(product: Product, limit: int = 3):
    if not product.category_id:
        return list(
            Product.objects.filter(is_available=True, stock__gt=0, needs_price=False)
            .exclude(id=product.id)[:limit]
        )
    return list(
        Product.objects.filter(
            category_id=product.category_id,
            is_available=True,
            stock__gt=0,
            needs_price=False,
        )
        .exclude(id=product.id)[:limit]
    )


def _extract_standalone_qty_unit(text: str):
    norm = normalize_number_phrases(text).strip()
    m = re.match(
        r'^(\d+(?:\.\d+)?)\s*([a-zA-Z\u0B80-\u0BFF\u0D00-\u0D7F]+)?$',
        norm,
    )
    if m:
        qty = float(m.group(1))
        raw_u = (m.group(2) or '').lower()
        unit = UNIT_SYNONYMS.get(raw_u) if raw_u else None
        return qty, unit
    return None, None


def _get_session_orders(session: ChatSession):
    q = Q(session_id=session.session_id)
    if session.customer_id:
        q |= Q(customer_id=session.customer_id)
    return Order.objects.filter(q).prefetch_related('items').order_by('-created_at')


def _handle_order_status(session: ChatSession, order_code: str | None) -> dict:
    orders = _get_session_orders(session)
    if order_code:
        order = orders.filter(code=order_code).first()
        if not order:
            return {
                'reply': f"I couldn't find Order #{order_code} in your session.",
                'metadata': {},
            }
        return {
            'reply': f"Order #{order.code} is currently **{order.get_status_display()}** (Payment: {order.payment_method} - {order.payment_status}).",
            'metadata': {'type': 'order_status', 'order_code': order.code, 'status': order.status},
        }

    count = orders.count()
    if count == 0:
        return {
            'reply': "You haven't placed an order in this chat yet. Tell me what you'd like to buy!",
            'metadata': {},
        }
    latest = orders.first()
    if count > 1:
        codes = ', '.join(f'#{o.code}' for o in orders[:4])
        return {
            'reply': f"Your latest order #{latest.code} is **{latest.get_status_display()}**. You also have orders: {codes}. Ask about any order ID for details!",
            'metadata': {'type': 'order_status', 'order_code': latest.code, 'status': latest.status},
        }
    return {
        'reply': f"Order #{latest.code} is currently **{latest.get_status_display()}**.",
        'metadata': {'type': 'order_status', 'order_code': latest.code, 'status': latest.status},
    }


@transaction.atomic
def _handle_cancel_order(session: ChatSession, order_code: str | None) -> dict:
    orders = _get_session_orders(session)
    order = orders.filter(code=order_code).first() if order_code else orders.first()
    if not order:
        return {'reply': "I couldn't find an order to cancel.", 'metadata': {}}
    if order.status == 'cancelled':
        return {'reply': f"Order #{order.code} is already cancelled.", 'metadata': {}}
    if order.status != 'placed':
        return {
            'reply': f"Sorry, Order #{order.code} is already {order.get_status_display().lower()}, so it can no longer be cancelled.",
            'metadata': {},
        }

    # Restore stock
    for item in order.items.select_related('product').all():
        if item.product:
            prod = Product.objects.select_for_update().get(id=item.product_id)
            prod.stock = prod.stock + item.quantity
            if prod.stock > 0:
                prod.is_available = True
            prod.save()

    order.status = 'cancelled'
    order.save()
    return {
        'reply': f"Order #{order.code} has been cancelled and stock has been restored.",
        'metadata': {'type': 'order_cancelled', 'order_code': order.code},
    }


@transaction.atomic
def _handle_edit_order(session: ChatSession, parsed: dict, store: StoreSettings) -> dict:
    orders = _get_session_orders(session)
    order = orders.first()
    if not order:
        return {'reply': "You don't have an active order to edit yet.", 'metadata': {}}
    if order.status != 'placed':
        return {
            'reply': f"Sorry, Order #{order.code} is already {order.get_status_display().lower()}, so it can no longer be edited.",
            'metadata': {},
        }

    added_msgs = []
    for req_item in parsed.get('items') or []:
        prod = Product.objects.select_for_update().filter(id=req_item.get('product_id')).first()
        if not prod or not prod.in_stock:
            continue
        qty = Decimal(str(req_item.get('quantity') or 1))
        unit = req_item.get('unit') or prod.unit
        converted_qty = convert_quantity(qty, unit, prod.unit)
        if converted_qty > prod.stock:
            return {
                'reply': f"Only {prod.stock.normalize()} {prod.unit} of {prod.name} is available.",
                'metadata': {},
            }
        prod.stock -= converted_qty
        prod.save()
        existing = order.items.filter(product=prod).first()
        if existing:
            existing.quantity += converted_qty
            existing.save()
        else:
            OrderItem.objects.create(
                order=order,
                product=prod,
                product_name=prod.name,
                quantity=converted_qty,
                unit=prod.unit,
                price_at_order=prod.price or Decimal('0'),
            )
        order.total = sum(i.quantity * i.price_at_order for i in order.items.all())
        added_msgs.append(f"{converted_qty.normalize()} {prod.unit} {prod.name}")

    if parsed.get('address'):
        order.address = parsed['address']
        added_msgs.append(f"address updated to {order.address}")

    order.save()
    if not added_msgs:
        return {
            'reply': f"What would you like to add or change on Order #{order.code}?",
            'metadata': {},
        }
    return {
        'reply': f"Updated Order #{order.code}: {', '.join(added_msgs)}. New total: {store.currency_symbol} {order.total:.2f}.",
        'metadata': {'type': 'order_updated', 'order_code': order.code},
    }


@transaction.atomic
def _finalize_order(session: ChatSession, draft: dict, store: StoreSettings) -> dict:
    order_items_to_create = []
    total = Decimal('0')

    for item in draft['items']:
        prod = Product.objects.select_for_update().get(id=item['product_id'])
        qty = Decimal(str(item['quantity']))
        if not prod.in_stock or prod.stock < qty:
            return {
                'error': f"Sorry, {prod.name} only has {prod.stock.normalize()} {prod.unit} left now."
            }
        prod.stock = prod.stock - qty
        prod.save()
        price = prod.price or Decimal('0')
        total += qty * price
        order_items_to_create.append((prod, qty, prod.unit, price))

    customer, _ = Customer.objects.get_or_create(
        phone=draft['phone'],
        defaults={'last_address': draft['address']},
    )
    if customer.last_address != draft['address']:
        customer.last_address = draft['address']
        customer.save()
    session.customer = customer

    payment_method = draft['payment_method']
    order = Order.objects.create(
        customer=customer,
        session_id=session.session_id,
        address=draft['address'],
        phone=draft['phone'],
        payment_method=payment_method,
        payment_status='pending',
        status='placed',
        total=total,
    )
    for prod, qty, unit, price in order_items_to_create:
        OrderItem.objects.create(
            order=order,
            product=prod,
            product_name=prod.name,
            quantity=qty,
            unit=unit,
            price_at_order=price,
        )

    AdminAlert.objects.create(
        order=order,
        message=f"New {payment_method} order #{order.code} ({store.currency_symbol} {total:.2f})",
    )

    should_ask_save = (
        not session.saved_profile
        or session.saved_profile.get('address') != order.address
        or session.saved_profile.get('phone') != order.phone
    )
    if should_ask_save:
        session.draft_order = {
            'awaiting_save_details': {
                'address': order.address,
                'phone': order.phone,
            }
        }
    else:
        session.draft_order = {}
    session.last_order_code = order.code
    session.save()

    items_summary = ', '.join(
        f"{qty.normalize()} {unit} {prod.name}" for prod, qty, unit, _ in order_items_to_create
    )
    summary_meta = {
        'order_code': order.code,
        'items': items_summary,
        'total': f"{total:.2f}",
        'currency': store.currency_symbol,
        'payment_method': payment_method,
        'address': order.address,
        'phone': order.phone,
    }

    save_prompt = (
        "\n\nWould you like me to save your address and phone for future orders? (Reply 'okay' to save)"
        if should_ask_save
        else ''
    )

    if payment_method == 'DIGITAL':
        return {
            'reply': (
                f"Order #{order.code} created for {items_summary} "
                f"(Total: {store.currency_symbol} {total:.2f}). "
                f"Please complete your Digital Payment below to confirm.{save_prompt}"
            ),
            'metadata': {'type': 'payment_pending', **summary_meta},
        }

    return {
        'reply': (
            f"Summary: {items_summary} | Total: {store.currency_symbol} {total:.2f} | "
            f"COD | {order.address}.\n"
            f"Order done! It will reach you {store.delivery_message}. Order ID: #{order.code}{save_prompt}"
        ),
        'metadata': {'type': 'order_confirmed', **summary_meta},
    }


def process_chat_message(session: ChatSession, text: str) -> dict:
    store = StoreSettings.get_solo()
    draft = dict(session.draft_order or {})
    ChatMessage.objects.create(session=session, sender='customer', text=text)

    # Handle consent to save address & phone after an order
    if draft.get('awaiting_save_details'):
        lower = text.strip().lower()
        pending_save = draft.pop('awaiting_save_details')
        if lower in ('yes', 'y', 'ok', 'okay', 'sure', 'save', 'save it', 'please save'):
            session.saved_profile = pending_save
            session.draft_order = {}
            session.save()
            reply = "Saved! On your next order, I'll ask if you want to use this same address and phone."
            ChatMessage.objects.create(session=session, sender='bot', text=reply)
            return {'reply': reply, 'metadata': {}}
        if lower in ('no', 'n', 'nope', 'skip', "don't save", 'dont save', 'no thanks'):
            session.draft_order = {}
            session.save()
            reply = "Okay, I won't save your details."
            ChatMessage.objects.create(session=session, sender='bot', text=reply)
            return {'reply': reply, 'metadata': {}}
        # Otherwise user moved on to a new request; clear prompt and continue

    # Handle confirmation to reuse saved address & phone
    if draft.get('awaiting_use_saved'):
        lower = text.strip().lower()
        draft.pop('awaiting_use_saved', None)
        if re.search(r'\b(same address|same|yes|y|ok|okay|sure|proceed|use saved)\b', lower):
            saved = session.saved_profile or {}
            if saved.get('address'):
                draft['address'] = saved['address']
            if saved.get('phone'):
                draft['phone'] = saved['phone']
        else:
            draft['awaiting_field'] = 'address'

    has_active_draft = bool(draft.get('items') or draft.get('awaiting_field'))

    # Check if we were waiting on a stock confirmation ("yes" / "no")
    if draft.get('pending_stock_confirm'):
        lower = text.strip().lower()
        pending = draft.pop('pending_stock_confirm')
        if lower in ('yes', 'y', 'ok', 'okay', 'sure', 'take it', 'fine'):
            for it in draft.get('items', []):
                if it['product_id'] == pending['product_id']:
                    it['quantity'] = pending['available']
                    it['unit'] = pending['unit']
                    break
            else:
                draft.setdefault('items', []).append(
                    {
                        'product_id': pending['product_id'],
                        'name': pending['name'],
                        'quantity': pending['available'],
                        'unit': pending['unit'],
                    }
                )
        elif lower in ('no', 'n', 'skip', 'cancel'):
            draft['items'] = [
                it for it in draft.get('items', []) if it['product_id'] != pending['product_id']
            ]
        else:
            # Maybe they typed a new quantity directly
            qty, unit = _extract_standalone_qty_unit(text)
            if qty is not None and qty <= pending['available']:
                for it in draft.get('items', []):
                    if it['product_id'] == pending['product_id']:
                        it['quantity'] = qty
                        it['unit'] = unit or pending['unit']
                draft.pop('pending_stock_confirm', None)
            else:
                draft['pending_stock_confirm'] = pending
                session.draft_order = draft
                session.save()
                reply = f"Please reply 'yes' to take {pending['available']} {pending['unit']} of {pending['name']}, or 'no' to skip it."
                ChatMessage.objects.create(session=session, sender='bot', text=reply)
                return {'reply': reply, 'metadata': {}}

    parsed = parse_customer_message(text, has_active_draft=has_active_draft)
    intent = parsed.get('intent')

    if intent == 'ENQUIRY':
        res = _handle_enquiry(parsed.get('enquiry_query') or text, store)
        ChatMessage.objects.create(
            session=session, sender='bot', text=res['reply'], metadata=res['metadata']
        )
        return res

    if intent == 'ORDER_STATUS':
        res = _handle_order_status(session, parsed.get('order_code'))
        ChatMessage.objects.create(
            session=session, sender='bot', text=res['reply'], metadata=res['metadata']
        )
        return res

    if intent == 'CANCEL_ORDER':
        res = _handle_cancel_order(session, parsed.get('order_code'))
        ChatMessage.objects.create(
            session=session, sender='bot', text=res['reply'], metadata=res['metadata']
        )
        return res

    if intent == 'EDIT_ORDER':
        res = _handle_edit_order(session, parsed, store)
        ChatMessage.objects.create(
            session=session, sender='bot', text=res['reply'], metadata=res['metadata']
        )
        return res

    if intent == 'SMALLTALK' and not has_active_draft:
        reply = (
            f"Hello! Welcome to {store.store_name}. "
            "Tell me what you'd like to order in one sentence, or ask 'What's available?'"
        )
        ChatMessage.objects.create(session=session, sender='bot', text=reply)
        return {'reply': reply, 'metadata': {}}

    # --- PLACE_ORDER & slot-filling ---
    draft.setdefault('items', [])
    awaiting = draft.pop('awaiting_field', None)

    # If we were waiting for a missing quantity on a specific item
    if awaiting == 'quantity':
        qty, unit = _extract_standalone_qty_unit(text)
        if qty is not None:
            for it in draft['items']:
                if it.get('quantity') is None:
                    it['quantity'] = qty
                    if unit:
                        it['unit'] = unit
                    break
    elif awaiting == 'address' and not parsed.get('address'):
        if len(text.strip()) >= 3 and not extract_phone(text):
            draft['address'] = text.strip()
    elif awaiting == 'phone' and not parsed.get('phone'):
        ph = extract_phone(text)
        if ph:
            draft['phone'] = ph

    # Merge newly parsed items
    for new_it in parsed.get('items') or []:
        prod = None
        if new_it.get('product_id'):
            prod = Product.objects.filter(id=new_it['product_id']).first()
        elif new_it.get('name'):
            prod = Product.objects.filter(name__iexact=new_it['name']).first()
        if not prod:
            continue

        # Check out-of-stock immediately
        if not prod.in_stock:
            similar = _find_similar_products(prod)
            cards = [_product_card_dict(s, store.currency_symbol) for s in similar]
            sim_names = ', '.join(s.name for s in similar)
            msg = f"{prod.name} is finished."
            if sim_names:
                msg += f" You can try similar items: {sim_names}."
            session.draft_order = draft
            session.save()
            meta = {'type': 'product_list', 'products': cards} if cards else {}
            ChatMessage.objects.create(session=session, sender='bot', text=msg, metadata=meta)
            return {'reply': msg, 'metadata': meta}

        qty = new_it.get('quantity')
        unit = new_it.get('unit') or prod.unit
        if qty is not None:
            converted = float(convert_quantity(Decimal(str(qty)), unit, prod.unit))
            unit = prod.unit
            qty = converted

        # Update existing item in draft or append
        existing = next((x for x in draft['items'] if x['product_id'] == prod.id), None)
        if existing:
            if qty is not None:
                existing['quantity'] = qty
                existing['unit'] = unit
        else:
            draft['items'].append(
                {
                    'product_id': prod.id,
                    'name': prod.name,
                    'quantity': qty,
                    'unit': unit,
                }
            )

    # Merge payment, address, phone
    if parsed.get('payment_method'):
        draft['payment_method'] = parsed['payment_method']
    elif not draft.get('payment_method'):
        pm = extract_payment_method(text)
        if pm:
            draft['payment_method'] = pm

    if parsed.get('address'):
        draft['address'] = parsed['address']
    elif not draft.get('address'):
        addr = extract_address(text)
        if addr:
            draft['address'] = addr

    if parsed.get('phone'):
        ph = extract_phone(str(parsed['phone']))
        if ph:
            draft['phone'] = ph
    elif not draft.get('phone'):
        ph = extract_phone(text)
        if ph:
            draft['phone'] = ph

    # Validate invalid phone attempt
    phone_error = get_invalid_phone_reason(text) if not draft.get('phone') else None
    if phone_error:
        draft['awaiting_field'] = 'phone'
        session.draft_order = draft
        session.save()
        ChatMessage.objects.create(session=session, sender='bot', text=phone_error)
        return {'reply': phone_error, 'metadata': {}}

    # Validate items exist
    if not draft['items']:
        session.draft_order = draft
        session.save()
        reply = 'What items would you like to order? (For example: "2kg rice and 1kg tomato")'
        ChatMessage.objects.create(session=session, sender='bot', text=reply)
        return {'reply': reply, 'metadata': {}}

    # Check missing quantity on any item -> ask ONLY about that item
    for it in draft['items']:
        if it.get('quantity') is None or float(it['quantity']) <= 0:
            draft['awaiting_field'] = 'quantity'
            session.draft_order = draft
            session.save()
            reply = f"How much {it['name'].lower()} do you need?"
            ChatMessage.objects.create(session=session, sender='bot', text=reply)
            return {'reply': reply, 'metadata': {}}

    # Check stock availability for each item
    for it in draft['items']:
        prod = Product.objects.filter(id=it['product_id']).first()
        if not prod or not prod.in_stock:
            draft['items'] = [x for x in draft['items'] if x['product_id'] != it['product_id']]
            session.draft_order = draft
            session.save()
            reply = f"{it['name']} is finished."
            ChatMessage.objects.create(session=session, sender='bot', text=reply)
            return {'reply': reply, 'metadata': {}}
        if Decimal(str(it['quantity'])) > prod.stock:
            avail = float(prod.stock)
            draft['pending_stock_confirm'] = {
                'product_id': prod.id,
                'name': prod.name,
                'available': avail,
                'unit': prod.unit,
            }
            session.draft_order = draft
            session.save()
            reply = f"We only have {prod.stock.normalize()} {prod.unit} of {prod.name} available. Would you like to take {prod.stock.normalize()} {prod.unit}?"
            ChatMessage.objects.create(session=session, sender='bot', text=reply)
            return {'reply': reply, 'metadata': {}}

    # Check payment method
    if not draft.get('payment_method'):
        if store.cod_enabled and not store.digital_payment_enabled:
            draft['payment_method'] = 'COD'
        elif store.digital_payment_enabled and not store.cod_enabled:
            draft['payment_method'] = 'DIGITAL'
        else:
            draft['awaiting_field'] = 'payment_method'
            session.draft_order = draft
            session.save()
            reply = 'Would you like Cash on Delivery or Digital Payment?'
            ChatMessage.objects.create(session=session, sender='bot', text=reply)
            return {'reply': reply, 'metadata': {}}

    # Offer saved address & phone if available and not yet provided in this order
    saved = session.saved_profile or {}
    if (
        not draft.get('address')
        and not draft.get('phone')
        and saved.get('address')
        and saved.get('phone')
    ):
        draft['awaiting_use_saved'] = True
        session.draft_order = draft
        session.save()
        reply = (
            f"Should I use your saved delivery details?\n"
            f"Address: {saved['address']}\n"
            f"Phone: {saved['phone']}\n"
            f"Reply 'same address' to proceed, or type a new address."
        )
        ChatMessage.objects.create(session=session, sender='bot', text=reply)
        return {'reply': reply, 'metadata': {}}

    # Check address
    if not draft.get('address'):
        draft['awaiting_field'] = 'address'
        session.draft_order = draft
        session.save()
        reply = 'What is your delivery address?'
        ChatMessage.objects.create(session=session, sender='bot', text=reply)
        return {'reply': reply, 'metadata': {}}

    # Check phone
    if not draft.get('phone'):
        draft['awaiting_field'] = 'phone'
        session.draft_order = draft
        session.save()
        reply = 'Please share your 10-digit mobile number.'
        ChatMessage.objects.create(session=session, sender='bot', text=reply)
        return {'reply': reply, 'metadata': {}}

    # Everything valid -> create order atomically
    result = _finalize_order(session, draft, store)
    if 'error' in result:
        reply = result['error']
        ChatMessage.objects.create(session=session, sender='bot', text=reply)
        return {'reply': reply, 'metadata': {}}

    ChatMessage.objects.create(
        session=session,
        sender='bot',
        text=result['reply'],
        metadata=result.get('metadata', {}),
    )
    return result

