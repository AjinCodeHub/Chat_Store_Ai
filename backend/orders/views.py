import json
import time
from django.db import transaction
from django.db.models import Q
from django.http import StreamingHttpResponse
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.authentication import JWTAuthentication

from store.models import Product
from store.views import IsStoreAdmin
from .models import AdminAlert, Order
from .serializers import AdminAlertSerializer, OrderSerializer


class PublicOrderStatusView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, code):
        order = Order.objects.filter(code=code).first()
        if not order:
            return Response({'detail': 'Order not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(
            {
                'code': order.code,
                'status': order.status,
                'status_display': order.get_status_display(),
                'payment_method': order.payment_method,
                'payment_status': order.payment_status,
                'total': str(order.total),
                'created_at': order.created_at,
            }
        )


class AdminOrderListView(APIView):
    permission_classes = [IsStoreAdmin]

    def get(self, request):
        qs = Order.objects.prefetch_related('items').all()
        status_filter = (request.query_params.get('status') or '').strip()
        search = (request.query_params.get('search') or '').strip()
        if status_filter:
            qs = qs.filter(status=status_filter)
        if search:
            qs = qs.filter(
                Q(code__icontains=search) | Q(phone__icontains=search) | Q(address__icontains=search)
            )
        serializer = OrderSerializer(qs[:100], many=True)
        return Response(serializer.data)


class AdminOrderStatusUpdateView(APIView):
    permission_classes = [IsStoreAdmin]

    @transaction.atomic
    def patch(self, request, pk):
        order = Order.objects.select_for_update().filter(pk=pk).first()
        if not order:
            return Response({'detail': 'Order not found.'}, status=status.HTTP_404_NOT_FOUND)
        new_status = (request.data.get('status') or '').strip()
        valid_statuses = dict(Order.STATUS_CHOICES)
        if new_status not in valid_statuses:
            return Response(
                {'detail': f'Invalid status. Choose from {", ".join(valid_statuses.keys())}.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Restore stock if admin transitions to cancelled from a non-cancelled status
        if new_status == 'cancelled' and order.status != 'cancelled':
            for item in order.items.select_related('product').all():
                if item.product_id:
                    prod = Product.objects.select_for_update().get(id=item.product_id)
                    prod.stock += item.quantity
                    if prod.stock > 0:
                        prod.is_available = True
                    prod.save()

        order.status = new_status
        order.save()
        return Response(OrderSerializer(order).data)


class AdminAlertListView(APIView):
    permission_classes = [IsStoreAdmin]

    def get(self, request):
        unread = AdminAlert.objects.filter(is_read=False).select_related('order')[:20]
        return Response(
            {
                'unread_count': AdminAlert.objects.filter(is_read=False).count(),
                'alerts': AdminAlertSerializer(unread, many=True).data,
            }
        )


class AdminAlertMarkReadView(APIView):
    permission_classes = [IsStoreAdmin]

    def post(self, request):
        AdminAlert.objects.filter(is_read=False).update(is_read=True)
        return Response({'detail': 'Alerts marked as read.'})


def admin_order_stream_view(request):
    """Server-Sent Events stream for new order alerts (accepts Bearer header or ?token=)."""
    jwt_auth = JWTAuthentication()
    user = None
    auth_header = request.headers.get('Authorization', '')
    raw_token = None
    if auth_header.startswith('Bearer '):
        raw_token = auth_header.split(' ', 1)[1].strip()
    elif request.GET.get('token'):
        raw_token = request.GET.get('token').strip()

    if raw_token:
        try:
            validated = jwt_auth.get_validated_token(raw_token)
            user = jwt_auth.get_user(validated)
        except Exception:
            user = None

    if not user or not user.is_staff:
        from django.http import JsonResponse
        return JsonResponse({'detail': 'Authentication required.'}, status=401)

    def event_stream():
        last_id = AdminAlert.objects.order_by('-id').values_list('id', flat=True).first() or 0
        yield f"data: {json.dumps({'type': 'connected', 'last_id': last_id})}\n\n"
        # Short-lived SSE loop (closes after ~25s so EventSource reconnects cleanly without tying up WSGI workers)
        for _ in range(12):
            time.sleep(2)
            new_alerts = list(
                AdminAlert.objects.filter(id__gt=last_id).select_related('order').order_by('id')
            )
            if new_alerts:
                last_id = new_alerts[-1].id
                payload = AdminAlertSerializer(new_alerts, many=True).data
                yield f"data: {json.dumps({'type': 'new_orders', 'alerts': payload})}\n\n"

    response = StreamingHttpResponse(event_stream(), content_type='text/event-stream')
    response['Cache-Control'] = 'no-cache'
    return response
