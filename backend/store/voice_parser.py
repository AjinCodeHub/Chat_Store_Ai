import re
from decimal import Decimal
from django.db import transaction
from store.models import Product, ProductAlias

UNIT_SYNONYMS = {
    'kg': 'kg',
    'kgs': 'kg',
    'kilo': 'kg',
    'kilos': 'kg',
    'kilogram': 'kg',
    'kilograms': 'kg',
    'கிலோ': 'kg',
    'കിലോ': 'kg',
    'g': 'g',
    'gm': 'g',
    'gms': 'g',
    'gram': 'g',
    'grams': 'g',
    'கிராம்': 'g',
    'ഗ്രാം': 'g',
    'l': 'litre',
    'ltr': 'litre',
    'litre': 'litre',
    'litres': 'litre',
    'liter': 'litre',
    'liters': 'litre',
    'லிட்டர்': 'litre',
    'ലിറ്റർ': 'litre',
    'ml': 'ml',
    'millilitre': 'ml',
    'milliliter': 'ml',
    'piece': 'piece',
    'pieces': 'piece',
    'pc': 'piece',
    'pcs': 'piece',
    'nos': 'piece',
    'dozen': 'dozen',
    'dozens': 'dozen',
    'packet': 'packet',
    'packets': 'packet',
    'pack': 'packet',
    'packs': 'packet',
    'pkt': 'packet',
}


def convert_quantity(qty: Decimal, from_unit: str, to_unit: str) -> Decimal:
    """Convert compatible units (kg<->g, litre<->ml). Otherwise return qty as-is."""
    if from_unit == to_unit:
        return qty
    if from_unit == 'g' and to_unit == 'kg':
        return qty / Decimal('1000')
    if from_unit == 'kg' and to_unit == 'g':
        return qty * Decimal('1000')
    if from_unit == 'ml' and to_unit == 'litre':
        return qty / Decimal('1000')
    if from_unit == 'litre' and to_unit == 'ml':
        return qty * Decimal('1000')
    return qty


def find_product_by_name_or_alias(query: str):
    """Match a product by exact/partial name or ProductAlias (case-insensitive)."""
    cleaned = query.strip().lower()
    if not cleaned:
        return None
    # Exact product name
    prod = Product.objects.filter(name__iexact=cleaned).first()
    if prod:
        return prod
    # Exact alias match
    alias = ProductAlias.objects.select_related('product').filter(text__iexact=cleaned).first()
    if alias:
        return alias.product
    # Partial match fallback
    prod = Product.objects.filter(name__icontains=cleaned).first()
    if prod:
        return prod
    alias = ProductAlias.objects.select_related('product').filter(text__icontains=cleaned).first()
    return alias.product if alias else None


def parse_voice_command(text: str) -> dict:
    """
    Parse admin voice text into a structured command:
    - remove: "remove onion" / "delete onion"
    - price: "tomato price 40" / "tomato rs 40"
    - add_stock: "tomato 500 kg" / "tomato 500 kg price 40"
    """
    raw = (text or '').strip()
    lower = raw.lower()
    if not raw:
        return {'intent': 'unknown', 'error': 'Empty voice command.'}

    # 1. Remove command
    remove_match = re.match(r'^(?:remove|delete|drop)\s+(.+)$', lower, re.IGNORECASE)
    if remove_match:
        target = remove_match.group(1).strip()
        return {'intent': 'remove', 'name': target}

    # 2. Extract optional price ("price 40" or "rs 40" or "@ 40")
    price = None
    price_pattern = re.search(
        r'(?:price|rate|cost|rs\.?|inr|₹)\s*[:=]?\s*(\d+(?:\.\d+)?)',
        lower,
        re.IGNORECASE,
    )
    text_wo_price = raw
    if price_pattern:
        price = Decimal(price_pattern.group(1))
        text_wo_price = (raw[:price_pattern.start()] + ' ' + raw[price_pattern.end():]).strip()

    # Check if it's purely a price update ("tomato price 40")
    if price is not None and not re.search(r'\d', text_wo_price):
        name = re.sub(r'\s+', ' ', text_wo_price).strip(' ,.-')
        if name:
            return {'intent': 'set_price', 'name': name, 'price': str(price)}

    # 3. Extract quantity and unit ("tomato 500 kg" or "500 kg tomato")
    qty_unit_match = re.search(
        r'(\d+(?:\.\d+)?)\s*([a-zA-Z\u0B80-\u0BFF\u0D00-\u0D7F]+)?',
        text_wo_price,
    )
    if qty_unit_match:
        qty = Decimal(qty_unit_match.group(1))
        raw_unit = (qty_unit_match.group(2) or '').strip().lower()
        unit = UNIT_SYNONYMS.get(raw_unit)
        # If raw_unit wasn't a unit (maybe part of name), keep it in name
        if unit:
            name_part = (
                text_wo_price[:qty_unit_match.start()] + ' ' + text_wo_price[qty_unit_match.end():]
            ).strip()
        else:
            unit = 'kg'
            name_part = (
                text_wo_price[:qty_unit_match.start(1)]
                + ' '
                + text_wo_price[qty_unit_match.end(1):]
            ).strip()
        name_part = re.sub(r'\s+', ' ', name_part).strip(' ,.-')
        if name_part:
            return {
                'intent': 'add_stock',
                'name': name_part,
                'quantity': str(qty),
                'unit': unit,
                'price': str(price) if price is not None else None,
            }

    return {'intent': 'unknown', 'error': f'Could not understand "{raw}". Try "tomato 500 kg".'}


@transaction.atomic
def execute_voice_command(parsed: dict, confirm: bool = False) -> dict:
    intent = parsed.get('intent')

    if intent == 'remove':
        product = find_product_by_name_or_alias(parsed['name'])
        if not product:
            return {'status': 'error', 'message': f'Product "{parsed["name"]}" not found.'}
        if not confirm:
            return {
                'status': 'confirm_required',
                'action': 'remove',
                'product': {'id': product.id, 'name': product.name},
                'message': f'Confirm removal of "{product.name}"?',
            }
        snapshot = {
            'name': product.name,
            'category_id': product.category_id,
            'price': str(product.price) if product.price is not None else None,
            'unit': product.unit,
            'stock': str(product.stock),
            'is_available': product.is_available,
            'needs_price': product.needs_price,
            'aliases': [{'text': a.text, 'language': a.language} for a in product.aliases.all()],
        }
        name = product.name
        product.delete()
        return {
            'status': 'saved',
            'message': f'Removed: {name}',
            'undo': {'type': 'recreate_product', 'snapshot': snapshot},
        }

    if intent == 'set_price':
        product = find_product_by_name_or_alias(parsed['name'])
        if not product:
            return {'status': 'error', 'message': f'Product "{parsed["name"]}" not found.'}
        prev_price = str(product.price) if product.price is not None else None
        prev_needs = product.needs_price
        new_price = Decimal(parsed['price'])
        product.price = new_price
        product.needs_price = False
        product.save()
        return {
            'status': 'saved',
            'message': f'Updated price: {product.name} = {new_price} / {product.unit}',
            'product_id': product.id,
            'undo': {
                'type': 'restore_price',
                'product_id': product.id,
                'previous_price': prev_price,
                'previous_needs_price': prev_needs,
            },
        }

    if intent == 'add_stock':
        qty = Decimal(parsed['quantity'])
        unit = parsed['unit']
        price = Decimal(parsed['price']) if parsed.get('price') is not None else None
        product = find_product_by_name_or_alias(parsed['name'])

        if product:
            prev_stock = product.stock
            prev_price = str(product.price) if product.price is not None else None
            prev_needs = product.needs_price
            converted_qty = convert_quantity(qty, unit, product.unit)
            product.stock = product.stock + converted_qty
            product.is_available = True
            if price is not None:
                product.price = price
                product.needs_price = False
            product.save()
            return {
                'status': 'saved',
                'message': f'Saved: {product.name}, +{converted_qty.normalize()} {product.unit} (total {product.stock.normalize()} {product.unit})',
                'product_id': product.id,
                'undo': {
                    'type': 'restore_stock',
                    'product_id': product.id,
                    'previous_stock': str(prev_stock),
                    'previous_price': prev_price,
                    'previous_needs_price': prev_needs,
                },
            }
        else:
            display_name = parsed['name'].strip().title()
            new_prod = Product.objects.create(
                name=display_name,
                unit=unit,
                stock=qty,
                price=price,
                needs_price=(price is None),
                is_available=True,
            )
            ProductAlias.objects.get_or_create(
                product=new_prod, text=display_name.lower(), defaults={'language': 'en'}
            )
            return {
                'status': 'saved',
                'message': f'Saved: {new_prod.name}, {qty.normalize()} {unit}'
                + (' (needs price)' if price is None else f' @ {price}'),
                'product_id': new_prod.id,
                'undo': {'type': 'delete_created', 'product_id': new_prod.id},
            }

    return {'status': 'error', 'message': parsed.get('error', 'Unknown voice command.')}


@transaction.atomic
def execute_voice_undo(undo_payload: dict) -> dict:
    u_type = undo_payload.get('type')
    if u_type == 'restore_stock':
        prod = Product.objects.filter(id=undo_payload['product_id']).first()
        if not prod:
            return {'status': 'error', 'message': 'Product no longer exists.'}
        prod.stock = Decimal(undo_payload['previous_stock'])
        prod.price = (
            Decimal(undo_payload['previous_price'])
            if undo_payload.get('previous_price') is not None
            else None
        )
        prod.needs_price = bool(undo_payload.get('previous_needs_price', False))
        prod.save()
        return {'status': 'undone', 'message': f'Reverted stock for {prod.name}.'}

    if u_type == 'restore_price':
        prod = Product.objects.filter(id=undo_payload['product_id']).first()
        if not prod:
            return {'status': 'error', 'message': 'Product no longer exists.'}
        prod.price = (
            Decimal(undo_payload['previous_price'])
            if undo_payload.get('previous_price') is not None
            else None
        )
        prod.needs_price = bool(undo_payload.get('previous_needs_price', False))
        prod.save()
        return {'status': 'undone', 'message': f'Reverted price for {prod.name}.'}

    if u_type == 'delete_created':
        prod = Product.objects.filter(id=undo_payload['product_id']).first()
        if prod:
            name = prod.name
            prod.delete()
            return {'status': 'undone', 'message': f'Removed newly created {name}.'}
        return {'status': 'undone', 'message': 'Already removed.'}

    if u_type == 'recreate_product':
        snap = undo_payload['snapshot']
        prod = Product.objects.create(
            name=snap['name'],
            category_id=snap.get('category_id'),
            price=Decimal(snap['price']) if snap.get('price') is not None else None,
            unit=snap['unit'],
            stock=Decimal(snap['stock']),
            is_available=snap['is_available'],
            needs_price=snap['needs_price'],
        )
        for a in snap.get('aliases', []):
            ProductAlias.objects.get_or_create(
                product=prod, text=a['text'], defaults={'language': a['language']}
            )
        return {'status': 'undone', 'message': f'Restored {prod.name}.'}

    return {'status': 'error', 'message': 'Invalid undo payload.'}

