import os
from decimal import Decimal
from django.contrib.auth.models import User
from django.core.management.base import BaseCommand
from django.utils.text import slugify
from store.models import Category, Product, ProductAlias, StoreSettings


SAMPLE_PRODUCTS = [
    {
        'name': 'Rice',
        'category': 'Grains & Staples',
        'price': Decimal('65.00'),
        'unit': 'kg',
        'stock': Decimal('100'),
        'aliases': [
            ('rice', 'en'),
            ('ponni rice', 'en'),
            ('arisi', 'ta'),
            ('அரிசி', 'ta'),
            ('ari', 'ml'),
            ('അരി', 'ml'),
            ('ചോറ്', 'ml'),
        ],
    },
    {
        'name': 'Tomato',
        'category': 'Vegetables',
        'price': Decimal('40.00'),
        'unit': 'kg',
        'stock': Decimal('50'),
        'aliases': [
            ('tomato', 'en'),
            ('tomatoes', 'en'),
            ('thakkali', 'ta'),
            ('தக்காளி', 'ta'),
            ('thakkali', 'ml'),
            ('തക്കാളി', 'ml'),
        ],
    },
    {
        'name': 'Onion',
        'category': 'Vegetables',
        'price': Decimal('45.00'),
        'unit': 'kg',
        'stock': Decimal('60'),
        'aliases': [
            ('onion', 'en'),
            ('onions', 'en'),
            ('vengayam', 'ta'),
            ('வெங்காயம்', 'ta'),
            ('ulli', 'ml'),
            ('സവാള', 'ml'),
            ('ഉള്ളി', 'ml'),
        ],
    },
    {
        'name': 'Potato',
        'category': 'Vegetables',
        'price': Decimal('35.00'),
        'unit': 'kg',
        'stock': Decimal('45'),
        'aliases': [
            ('potato', 'en'),
            ('potatoes', 'en'),
            ('urulaikizhangu', 'ta'),
            ('உருளைக்கிழங்கு', 'ta'),
            ('urulakizhangu', 'ml'),
            ('ഉരുളക്കിഴങ്ങ്', 'ml'),
        ],
    },
    {
        'name': 'Carrot',
        'category': 'Vegetables',
        'price': Decimal('55.00'),
        'unit': 'kg',
        'stock': Decimal('25'),
        'aliases': [
            ('carrot', 'en'),
            ('carrots', 'en'),
            ('கேரட்', 'ta'),
            ('കാരറ്റ്', 'ml'),
        ],
    },
    {
        'name': 'Banana',
        'category': 'Fruits',
        'price': Decimal('60.00'),
        'unit': 'dozen',
        'stock': Decimal('20'),
        'aliases': [
            ('banana', 'en'),
            ('bananas', 'en'),
            ('vazhaipazham', 'ta'),
            ('வாழைப்பழம்', 'ta'),
            ('pazham', 'ml'),
            ('പഴം', 'ml'),
        ],
    },
    {
        'name': 'Apple',
        'category': 'Fruits',
        'price': Decimal('180.00'),
        'unit': 'kg',
        'stock': Decimal('18'),
        'aliases': [
            ('apple', 'en'),
            ('apples', 'en'),
            ('ஆப்பிள்', 'ta'),
            ('ആപ്പിൾ', 'ml'),
        ],
    },
    {
        'name': 'Milk',
        'category': 'Dairy',
        'price': Decimal('56.00'),
        'unit': 'litre',
        'stock': Decimal('40'),
        'aliases': [
            ('milk', 'en'),
            ('paal', 'ta'),
            ('பால்', 'ta'),
            ('pal', 'ml'),
            ('പാൽ', 'ml'),
        ],
    },
    {
        'name': 'Curd',
        'category': 'Dairy',
        'price': Decimal('35.00'),
        'unit': 'packet',
        'stock': Decimal('30'),
        'aliases': [
            ('curd', 'en'),
            ('yogurt', 'en'),
            ('thayir', 'ta'),
            ('தயிர்', 'ta'),
            ('thairu', 'ml'),
            ('തൈര്', 'ml'),
        ],
    },
    {
        'name': 'Eggs',
        'category': 'Dairy',
        'price': Decimal('84.00'),
        'unit': 'dozen',
        'stock': Decimal('25'),
        'aliases': [
            ('egg', 'en'),
            ('eggs', 'en'),
            ('muttai', 'ta'),
            ('முட்டை', 'ta'),
            ('mutta', 'ml'),
            ('മുട്ട', 'ml'),
        ],
    },
    {
        'name': 'Sugar',
        'category': 'Grains & Staples',
        'price': Decimal('48.00'),
        'unit': 'kg',
        'stock': Decimal('50'),
        'aliases': [
            ('sugar', 'en'),
            ('sarkarai', 'ta'),
            ('சர்க்கரை', 'ta'),
            ('panchasara', 'ml'),
            ('പഞ്ചസാര', 'ml'),
        ],
    },
    {
        'name': 'Toor Dal',
        'category': 'Grains & Staples',
        'price': Decimal('145.00'),
        'unit': 'kg',
        'stock': Decimal('35'),
        'aliases': [
            ('dal', 'en'),
            ('toor dal', 'en'),
            ('paruppu', 'ta'),
            ('பருப்பு', 'ta'),
            ('parippu', 'ml'),
            ('പരിപ്പ്', 'ml'),
        ],
    },
    {
        'name': 'Coconut Oil',
        'category': 'Spices & Oils',
        'price': Decimal('220.00'),
        'unit': 'litre',
        'stock': Decimal('20'),
        'aliases': [
            ('coconut oil', 'en'),
            ('oil', 'en'),
            ('thengai ennai', 'ta'),
            ('தேங்காய் எண்ணெய்', 'ta'),
            ('velichenna', 'ml'),
            ('വെളിച്ചെണ്ണ', 'ml'),
        ],
    },
    {
        'name': 'Bread',
        'category': 'Snacks & Beverages',
        'price': Decimal('42.00'),
        'unit': 'packet',
        'stock': Decimal('15'),
        'aliases': [
            ('bread', 'en'),
            ('ரொட்டி', 'ta'),
            ('ബ്രഡ്', 'ml'),
        ],
    },
    {
        'name': 'Mango',
        'category': 'Fruits',
        'price': Decimal('120.00'),
        'unit': 'kg',
        'stock': Decimal('0'),
        'is_available': False,
        'aliases': [
            ('mango', 'en'),
            ('mangoes', 'en'),
            ('maambazham', 'ta'),
            ('மாம்பழம்', 'ta'),
            ('manga', 'ml'),
            ('മാങ്ങ', 'ml'),
        ],
    },
]


class Command(BaseCommand):
    help = 'Seed initial admin user, store settings, categories, and 15 sample products.'

    def handle(self, *args, **options):
        username = os.getenv('ADMIN_USERNAME', 'admin')
        password = os.getenv('ADMIN_PASSWORD', 'admin1234')
        email = os.getenv('ADMIN_EMAIL', 'admin@chatstore.local')

        user, created = User.objects.get_or_create(
            username=username,
            defaults={'email': email, 'is_staff': True, 'is_superuser': True},
        )
        if created:
            user.set_password(password)
            user.save()
            self.stdout.write(self.style.SUCCESS(f'Created admin user: {username}'))
        else:
            if not user.is_staff:
                user.is_staff = True
                user.save()
            self.stdout.write(f'Admin user already exists: {username}')

        StoreSettings.get_solo()
        self.stdout.write(self.style.SUCCESS('Ensured StoreSettings singleton.'))

        cat_map = {}
        for item in SAMPLE_PRODUCTS:
            cat_name = item['category']
            if cat_name not in cat_map:
                cat, _ = Category.objects.get_or_create(
                    name=cat_name,
                    defaults={'slug': slugify(cat_name)},
                )
                cat_map[cat_name] = cat

        created_count = 0
        for item in SAMPLE_PRODUCTS:
            product, p_created = Product.objects.get_or_create(
                name=item['name'],
                defaults={
                    'category': cat_map[item['category']],
                    'price': item['price'],
                    'unit': item['unit'],
                    'stock': item['stock'],
                    'is_available': item.get('is_available', True),
                    'needs_price': False,
                },
            )
            if p_created:
                created_count += 1
            for alias_text, lang in item['aliases']:
                ProductAlias.objects.get_or_create(
                    product=product,
                    text=alias_text,
                    defaults={'language': lang},
                )

        self.stdout.write(
            self.style.SUCCESS(
                f'Seeded {created_count} new products (total: {Product.objects.count()}).'
            )
        )

