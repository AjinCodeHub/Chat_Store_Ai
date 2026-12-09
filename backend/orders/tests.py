from decimal import Decimal
from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APITestCase
from orders.models import AdminAlert, Order
from store.models import Category, Product, StoreSettings


class Phase5OrdersAndTrackingTests(APITestCase):
    def setUp(self):
        StoreSettings.get_solo()
        self.admin = User.objects.create_user(
            username='admin', password='secret123', is_staff=True
        )
        self.cat = Category.objects.create(name='Vegetables', slug='vegetables')
        self.tomato = Product.objects.create(
            name='Tomato', category=self.cat, price=Decimal('40.00'), unit='kg', stock=Decimal('20')
        )

    def test_admin_orders_require_auth(self):
        res = self.client.get('/api/v1/admin/orders/')
        self.assertIn(res.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))
        res_alerts = self.client.get('/api/v1/admin/orders/alerts/')
        self.assertIn(
            res_alerts.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN)
        )

    def test_order_tracking_and_cancel_blocked_after_packed(self):
        res = self.client.post(
            '/api/v1/chat/message/',
            {'message': '2kg tomato cod address is KSR college 9876543210'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        sid = res.data['session_id']
        order = Order.objects.first()
        self.assertIsNotNone(order)
        self.assertEqual(AdminAlert.objects.filter(is_read=False).count(), 1)

        # Admin marks order as packed
        self.client.force_authenticate(user=self.admin)
        res_patch = self.client.patch(
            f'/api/v1/admin/orders/{order.id}/status/',
            {'status': 'packed'},
            format='json',
        )
        self.assertEqual(res_patch.status_code, status.HTTP_200_OK)

        # Customer checks status in chat
        self.client.force_authenticate(user=None)
        res_status = self.client.post(
            '/api/v1/chat/message/',
            {'session_id': sid, 'message': 'where is my order?'},
            format='json',
        )
        self.assertIn('Packed', res_status.data['reply'])

        # Customer tries to cancel -> refused
        res_cancel = self.client.post(
            '/api/v1/chat/message/',
            {'session_id': sid, 'message': 'cancel my order'},
            format='json',
        )
        self.assertIn('already packed', res_cancel.data['reply'].lower())
        order.refresh_from_db()
        self.assertEqual(order.status, 'packed')

    def test_cancel_while_placed_restores_stock(self):
        res = self.client.post(
            '/api/v1/chat/message/',
            {'message': '3kg tomato cod address is KSR college 9876543210'},
            format='json',
        )
        sid = res.data['session_id']
        self.tomato.refresh_from_db()
        self.assertEqual(self.tomato.stock, Decimal('17'))

        res_cancel = self.client.post(
            '/api/v1/chat/message/',
            {'session_id': sid, 'message': 'cancel my order'},
            format='json',
        )
        self.assertIn('cancelled', res_cancel.data['reply'].lower())
        self.tomato.refresh_from_db()
        self.assertEqual(self.tomato.stock, Decimal('20'))
