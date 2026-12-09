import hashlib
import hmac
import json
import uuid
import razorpay
from django.conf import settings
from django.db import transaction
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from chat.models import ChatMessage, ChatSession
from orders.models import Order
from store.models import StoreSettings
from .models import Payment


class CreatePaymentView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        order_code = str(request.data.get('order_code') or '').strip()
        order = Order.objects.filter(code=order_code).first()
        if not order:
            return Response({'detail': 'Order not found.'}, status=status.HTTP_404_NOT_FOUND)
        if order.payment_status == 'paid':
            return Response({'detail': 'Order is already paid.'}, status=status.HTTP_400_BAD_REQUEST)

        amount_paise = int(order.total * 100)
        key_id = getattr(settings, 'RAZORPAY_KEY_ID', '')
        key_secret = getattr(settings, 'RAZORPAY_KEY_SECRET', '')

        if key_id and key_secret:
            client = razorpay.Client(auth=(key_id, key_secret))
            rzp_order = client.order.create(
                {
                    'amount': amount_paise,
                    'currency': 'INR',
                    'receipt': f'order_{order.code}',
                    'payment_capture': 1,
                }
            )
            rzp_order_id = rzp_order['id']
            mode = 'razorpay'
        else:
            rzp_order_id = f'order_mock_{uuid.uuid4().hex[:12]}'
            mode = 'mock'

        Payment.objects.create(
            order=order,
            razorpay_order_id=rzp_order_id,
            amount=order.total,
            status='created',
        )

        return Response(
            {
                'mode': mode,
                'key_id': key_id,
                'razorpay_order_id': rzp_order_id,
                'amount_paise': amount_paise,
                'order_code': order.code,
            }
        )


class VerifyPaymentView(APIView):
    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def post(self, request):
        order_code = str(request.data.get('order_code') or '').strip()
        rzp_order_id = str(request.data.get('razorpay_order_id') or '').strip()
        rzp_payment_id = str(request.data.get('razorpay_payment_id') or '').strip()
        rzp_signature = str(request.data.get('razorpay_signature') or '').strip()

        payment = Payment.objects.select_for_update().filter(
            razorpay_order_id=rzp_order_id
        ).first()
        order = Order.objects.select_for_update().filter(code=order_code).first()
        if not payment or not order:
            return Response({'detail': 'Payment or order not found.'}, status=status.HTTP_404_NOT_FOUND)

        key_id = getattr(settings, 'RAZORPAY_KEY_ID', '')
        key_secret = getattr(settings, 'RAZORPAY_KEY_SECRET', '')
        if key_id and key_secret and not rzp_order_id.startswith('order_mock_'):
            client = razorpay.Client(auth=(key_id, key_secret))
            try:
                client.utility.verify_payment_signature(
                    {
                        'razorpay_order_id': rzp_order_id,
                        'razorpay_payment_id': rzp_payment_id,
                        'razorpay_signature': rzp_signature,
                    }
                )
            except razorpay.errors.SignatureVerificationError:
                payment.status = 'failed'
                payment.save()
                order.payment_status = 'failed'
                order.save()
                return Response(
                    {'detail': 'Invalid Razorpay signature.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        payment.razorpay_payment_id = rzp_payment_id
        payment.razorpay_signature = rzp_signature
        payment.status = 'paid'
        payment.save()

        order.payment_status = 'paid'
        order.save()

        store = StoreSettings.get_solo()
        msg = f"Payment successful! Order done! It will reach you {store.delivery_message}. Order ID: #{order.code}"
        if order.session_id:
            session = ChatSession.objects.filter(session_id=order.session_id).first()
            if session:
                ChatMessage.objects.create(
                    session=session,
                    sender='bot',
                    text=msg,
                    metadata={'type': 'order_confirmed', 'order_code': order.code},
                )

        return Response({'status': 'paid', 'order_code': order.code, 'message': msg})


class RazorpayWebhookView(APIView):
    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def post(self, request):
        webhook_secret = getattr(settings, 'RAZORPAY_WEBHOOK_SECRET', '')
        signature = request.headers.get('X-Razorpay-Signature', '')
        body_bytes = request.body

        if webhook_secret:
            expected = hmac.new(
                webhook_secret.encode('utf-8'),
                body_bytes,
                hashlib.sha256,
            ).hexdigest()
            if not hmac.compare_digest(expected, signature):
                return Response({'detail': 'Invalid webhook signature.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            payload = json.loads(body_bytes.decode('utf-8'))
        except Exception:
            return Response({'detail': 'Invalid JSON.'}, status=status.HTTP_400_BAD_REQUEST)

        event = payload.get('event', '')
        payment_entity = payload.get('payload', {}).get('payment', {}).get('entity', {})
        rzp_order_id = payment_entity.get('order_id')
        rzp_payment_id = payment_entity.get('id', '')

        if rzp_order_id:
            payment = Payment.objects.select_for_update().filter(
                razorpay_order_id=rzp_order_id
            ).first()
            if payment:
                order = payment.order
                if event in ('payment.captured', 'order.paid'):
                    payment.status = 'paid'
                    payment.razorpay_payment_id = rzp_payment_id
                    payment.save()
                    order.payment_status = 'paid'
                    order.save()
                elif event == 'payment.failed':
                    payment.status = 'failed'
                    payment.save()
                    order.payment_status = 'failed'
                    order.save()

        return Response({'status': 'ok'})
