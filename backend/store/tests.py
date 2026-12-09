from django.contrib.auth.models import User
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from store.models import Category, Product, StoreSettings


class Phase1StoreTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username='owner', password='secret123', is_staff=True
        )
        self.customer = User.objects.create_user(
            username='cust', password='secret123', is_staff=False
        )
        StoreSettings.get_solo()
        self.category = Category.objects.create(name='Vegetables', slug='vegetables')

    def test_public_endpoints_accessible(self):
        res_store = self.client.get('/api/v1/store/')
        self.assertEqual(res_store.status_code, status.HTTP_200_OK)
        self.assertEqual(res_store.data['store_name'], 'ChatStore')

        res_products = self.client.get('/api/v1/products/')
        self.assertEqual(res_products.status_code, status.HTTP_200_OK)

    def test_admin_endpoints_require_auth_and_staff(self):
        for url in [
            '/api/v1/admin/settings/',
            '/api/v1/admin/products/',
            '/api/v1/admin/categories/',
        ]:
            res = self.client.get(url)
            self.assertIn(res.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))

        # Non-staff user gets 403
        self.client.force_authenticate(user=self.customer)
        res_cust = self.client.get('/api/v1/admin/products/')
        self.assertEqual(res_cust.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_login_and_product_crud_with_aliases(self):
        res_login = self.client.post(
            '/api/v1/auth/login/',
            {'username': 'owner', 'password': 'secret123'},
            format='json',
        )
        self.assertEqual(res_login.status_code, status.HTTP_200_OK)
        token = res_login.data['access']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

        # Update store name
        res_settings = self.client.put(
            '/api/v1/admin/settings/',
            {'store_name': 'FreshMart', 'delivery_message': 'in 10 mins'},
            format='json',
        )
        self.assertEqual(res_settings.status_code, status.HTTP_200_OK)
        self.assertEqual(res_settings.data['store_name'], 'FreshMart')

        # Create product with aliases
        res_create = self.client.post(
            '/api/v1/admin/products/',
            {
                'name': 'Spinach',
                'category': self.category.id,
                'price': '25.00',
                'unit': 'packet',
                'stock': '20',
                'aliases': [
                    {'text': 'keerai', 'language': 'ta'},
                    {'text': 'cheera', 'language': 'ml'},
                ],
            },
            format='json',
        )
        self.assertEqual(res_create.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(res_create.data['aliases']), 2)
        self.assertEqual(Product.objects.count(), 1)

    def test_voice_add_stock_price_remove_and_undo(self):
        self.client.force_authenticate(user=self.admin)
        tomato = Product.objects.create(
            name='Tomato', category=self.category, price='40.00', unit='kg', stock='10'
        )

        # 1. Add stock to existing product
        res = self.client.post(
            '/api/v1/admin/products/voice/', {'text': 'tomato 500 kg'}, format='json'
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['status'], 'saved')
        tomato.refresh_from_db()
        self.assertEqual(float(tomato.stock), 510.0)

        # 2. Undo stock addition
        res_undo = self.client.post(
            '/api/v1/admin/products/voice/undo/',
            {'undo': res.data['undo']},
            format='json',
        )
        self.assertEqual(res_undo.status_code, status.HTTP_200_OK)
        tomato.refresh_from_db()
        self.assertEqual(float(tomato.stock), 10.0)

        # 3. Voice create new product without price -> needs_price=True
        res_new = self.client.post(
            '/api/v1/admin/products/voice/', {'text': 'brinjal 25 kg'}, format='json'
        )
        self.assertEqual(res_new.status_code, status.HTTP_200_OK)
        brinjal = Product.objects.get(name='Brinjal')
        self.assertTrue(brinjal.needs_price)

        # 4. Voice price update
        res_price = self.client.post(
            '/api/v1/admin/products/voice/', {'text': 'brinjal price 35'}, format='json'
        )
        self.assertEqual(res_price.status_code, status.HTTP_200_OK)
        brinjal.refresh_from_db()
        self.assertFalse(brinjal.needs_price)
        self.assertEqual(float(brinjal.price), 35.0)

        # 5. Voice remove requires confirmation
        res_rem1 = self.client.post(
            '/api/v1/admin/products/voice/', {'text': 'remove brinjal'}, format='json'
        )
        self.assertEqual(res_rem1.status_code, status.HTTP_200_OK)
        self.assertEqual(res_rem1.data['status'], 'confirm_required')
        self.assertTrue(Product.objects.filter(id=brinjal.id).exists())

        res_rem2 = self.client.post(
            '/api/v1/admin/products/voice/',
            {'text': 'remove brinjal', 'confirm': True},
            format='json',
        )
        self.assertEqual(res_rem2.status_code, status.HTTP_200_OK)
        self.assertFalse(Product.objects.filter(id=brinjal.id).exists())
