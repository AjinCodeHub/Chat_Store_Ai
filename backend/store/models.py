from django.db import models


class StoreSettings(models.Model):
    """Singleton store configuration managed by the admin."""

    store_name = models.CharField(max_length=120, default='ChatStore')
    tagline = models.CharField(
        max_length=255, default='Tell us what you want. We bring it.'
    )
    logo = models.ImageField(upload_to='store/', null=True, blank=True)
    welcome_message = models.TextField(
        default="Hi! Tell me what you'd like to buy today, or ask what's available."
    )
    delivery_message = models.CharField(
        max_length=160, default='within a minute'
    )
    currency_symbol = models.CharField(max_length=10, default='INR')
    cod_enabled = models.BooleanField(default=True)
    digital_payment_enabled = models.BooleanField(default=True)
    auto_save_voice = models.BooleanField(default=True)
    contact_phone = models.CharField(max_length=20, blank=True, default='+91 98765 43210')
    contact_email = models.EmailField(blank=True, default='hello@chatstore.local')
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Store Settings'
        verbose_name_plural = 'Store Settings'

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def __str__(self):
        return self.store_name


class Category(models.Model):
    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(max_length=90, unique=True)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name']
        verbose_name_plural = 'Categories'

    def __str__(self):
        return self.name


class Product(models.Model):
    UNIT_CHOICES = [
        ('kg', 'kg'),
        ('g', 'g'),
        ('litre', 'litre'),
        ('ml', 'ml'),
        ('piece', 'piece'),
        ('dozen', 'dozen'),
        ('packet', 'packet'),
    ]

    name = models.CharField(max_length=120)
    category = models.ForeignKey(
        Category,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='products',
    )
    price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    unit = models.CharField(max_length=16, choices=UNIT_CHOICES, default='kg')
    stock = models.DecimalField(max_digits=10, decimal_places=3, default=0)
    image = models.ImageField(upload_to='products/', null=True, blank=True)
    is_available = models.BooleanField(default=True)
    needs_price = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']

    @property
    def in_stock(self):
        return self.is_available and self.stock > 0 and not self.needs_price

    def __str__(self):
        return f"{self.name} ({self.unit})"


class ProductAlias(models.Model):
    LANGUAGE_CHOICES = [
        ('en', 'English'),
        ('ta', 'Tamil'),
        ('ml', 'Malayalam'),
    ]

    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name='aliases'
    )
    text = models.CharField(max_length=120)
    language = models.CharField(max_length=5, choices=LANGUAGE_CHOICES, default='en')

    class Meta:
        unique_together = ('product', 'text')
        ordering = ['language', 'text']

    def __str__(self):
        return f"{self.text} [{self.language}] -> {self.product.name}"
