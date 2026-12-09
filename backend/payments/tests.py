from decimal import Decimal
from rest_framework import status
from rest_framework.test import APITestCase
from orders.models import Order
from store.models import Category, Product, StoreSettings


class Phase6PaymentsTests(APITestCase):
    def setUp(self):
        StoreSettings.get_solo()
        self.cat = Category.objects.create(name='Vegetables', slug='vegetables')
        self.tomato = Product.objects.create(
            name='Tomato', category=self.cat, price=Decimal('40.00'), unit='kg', stock=Decimal('20')
        )

    def test_digital_payment_pending_then_verify(self):
        res = self.client.post(
            '/api/v1/chat/message/',
            {'message': '2kg tomato digital payment address is KSR college 9876543210'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['metadata']['type'], 'payment_pending')
        order = Order.objects.first()
        self.assertEqual(order.payment_status, 'pending')

        res_create = self.client.post(
            '/api/v1/payments/create/',
            {'order_code': order.code},
            format='json',
        )
        self.assertEqual(res_create.status_code, status.HTTP_200_OK)
        rzp_oid = res_create.data['razorpay_order_id']

        res_verify = self.client.post(
            '/api/v1/payments/verify/',
            {
                'order_code': order.code,
                'razorpay_order_id': rzp_oid,
                'razorpay_payment_id': 'pay_mock_123',
                'razorpay_signature': 'sig_mock',
            },
            format='json',
        )
        self.assertEqual(res_verify.status_code, status.HTTP_200_OK)
        order.refresh_from_db()
        self.assertEqual(order.payment_status, 'paid')
