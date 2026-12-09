from decimal import Decimal
from rest_framework import status
from rest_framework.test import APITestCase
from orders.models import Order
from store.models import Category, Product, ProductAlias, StoreSettings


class Phase4ChatOrderTests(APITestCase):
    def setUp(self):
        StoreSettings.get_solo()
        self.veg = Category.objects.create(name='Vegetables', slug='vegetables')
        self.grains = Category.objects.create(name='Grains & Staples', slug='grains-staples')

        self.rice = Product.objects.create(
            name='Rice', category=self.grains, price=Decimal('65.00'), unit='kg', stock=Decimal('10')
        )
        ProductAlias.objects.create(product=self.rice, text='arisi', language='ta')

        self.tomato = Product.objects.create(
            name='Tomato', category=self.veg, price=Decimal('40.00'), unit='kg', stock=Decimal('5')
        )
        ProductAlias.objects.create(product=self.tomato, text='thakkali', language='ta')

        self.onion = Product.objects.create(
            name='Onion', category=self.veg, price=Decimal('45.00'), unit='kg', stock=Decimal('8')
        )
        self.carrot = Product.objects.create(
            name='Carrot',
            category=self.veg,
            price=Decimal('55.00'),
            unit='kg',
            stock=Decimal('0'),
            is_available=False,
        )

    def test_enquiry_returns_product_cards(self):
        res = self.client.post(
            '/api/v1/chat/message/',
            {'message': "What's available?"},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['metadata']['type'], 'product_list')
        self.assertGreaterEqual(len(res.data['metadata']['products']), 3)

    def test_acceptance_sentence_missing_quantity_then_order_created(self):
        res1 = self.client.post(
            '/api/v1/chat/message/',
            {
                'message': '2kg rice and tomato in cash on delivery and address is KSR college 5121212121'
            },
            format='json',
        )
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.assertEqual(res1.data['reply'], 'How much tomato do you need?')
        sid = res1.data['session_id']

        res2 = self.client.post(
            '/api/v1/chat/message/',
            {'session_id': sid, 'message': '1 kg'},
            format='json',
        )
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertIn('Order done! It will reach you within a minute.', res2.data['reply'])
        self.assertEqual(Order.objects.count(), 1)

        self.rice.refresh_from_db()
        self.tomato.refresh_from_db()
        self.assertEqual(self.rice.stock, Decimal('8'))
        self.assertEqual(self.tomato.stock, Decimal('4'))

    def test_fraction_and_gram_conversion_with_aliases(self):
        res = self.client.post(
            '/api/v1/chat/message/',
            {
                'message': 'half kg arisi and 250 grams thakkali cod address is Anna Nagar 9876543210'
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('Order done!', res.data['reply'])
        self.rice.refresh_from_db()
        self.tomato.refresh_from_db()
        self.assertEqual(self.rice.stock, Decimal('9.5'))
        self.assertEqual(self.tomato.stock, Decimal('4.75'))

    def test_invalid_phone_asks_only_for_phone(self):
        res = self.client.post(
            '/api/v1/chat/message/',
            {'message': '1kg rice cod address is MG Road phone 12345'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('5 digits', res.data['reply'])
        self.assertEqual(Order.objects.count(), 0)

        res11 = self.client.post(
            '/api/v1/chat/message/',
            {'session_id': res.data['session_id'], 'message': '12345698702'},
            format='json',
        )
        self.assertEqual(res11.status_code, status.HTTP_200_OK)
        self.assertIn('11 digits (12345698702)', res11.data['reply'])
        self.assertEqual(Order.objects.count(), 0)

    def test_out_of_stock_suggests_similar_category_items(self):
        res = self.client.post(
            '/api/v1/chat/message/',
            {'message': '1kg carrot'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('Carrot is finished', res.data['reply'])
        self.assertEqual(res.data['metadata']['type'], 'product_list')
        names = [p['name'] for p in res.data['metadata']['products']]
        self.assertIn('Tomato', names)

    def test_requested_qty_exceeds_stock(self):
        res = self.client.post(
            '/api/v1/chat/message/',
            {'message': '20kg tomato'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('only have 5 kg of Tomato', res.data['reply'])

    def test_save_and_reuse_address_and_phone_on_upcoming_order(self):
        # First order
        res1 = self.client.post(
            '/api/v1/chat/message/',
            {'message': '1kg rice cod address is KSR college 5121212121'},
            format='json',
        )
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.assertIn('save your address and phone', res1.data['reply'].lower())
        sid = res1.data['session_id']

        # User says okay to save
        res_save = self.client.post(
            '/api/v1/chat/message/',
            {'session_id': sid, 'message': 'okay'},
            format='json',
        )
        self.assertEqual(res_save.status_code, status.HTTP_200_OK)
        self.assertIn('saved!', res_save.data['reply'].lower())

        # Second order without address/phone -> bot asks if same address
        res2 = self.client.post(
            '/api/v1/chat/message/',
            {'session_id': sid, 'message': '1kg tomato cod'},
            format='json',
        )
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertIn('same address', res2.data['reply'].lower())
        self.assertIn('KSR college', res2.data['reply'])

        # User replies 'same address' -> order proceeds immediately
        res_confirm = self.client.post(
            '/api/v1/chat/message/',
            {'session_id': sid, 'message': 'same address'},
            format='json',
        )
        self.assertEqual(res_confirm.status_code, status.HTTP_200_OK)
        self.assertIn('Order done!', res_confirm.data['reply'])
        self.assertEqual(Order.objects.count(), 2)
