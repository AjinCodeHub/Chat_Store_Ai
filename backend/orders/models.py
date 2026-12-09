import random
from django.db import models
from store.models import Product


class Customer(models.Model):
    phone = models.CharField(max_length=15, unique=True)
    name = models.CharField(max_length=120, blank=True)
    last_address = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.phone} ({self.name or 'Customer'})"


def generate_order_code():
    return str(random.randint(1000, 9999))


class Order(models.Model):
    PAYMENT_METHOD_CHOICES = [
        ('COD', 'Cash on Delivery'),
        ('DIGITAL', 'Digital Payment'),
    ]
    PAYMENT_STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('paid', 'Paid'),
        ('failed', 'Failed'),
    ]
    STATUS_CHOICES = [
        ('placed', 'Placed'),
        ('packed', 'Packed'),
        ('out_for_delivery', 'Out for Delivery'),
        ('delivered', 'Delivered'),
        ('cancelled', 'Cancelled'),
    ]

    code = models.CharField(max_length=16, unique=True, db_index=True)
    customer = models.ForeignKey(
        Customer, on_delete=models.SET_NULL, null=True, blank=True, related_name='orders'
    )
    session_id = models.CharField(max_length=64, blank=True, db_index=True)
    address = models.TextField()
    phone = models.CharField(max_length=15, db_index=True)
    payment_method = models.CharField(
        max_length=16, choices=PAYMENT_METHOD_CHOICES, default='COD'
    )
    payment_status = models.CharField(
        max_length=16, choices=PAYMENT_STATUS_CHOICES, default='pending'
    )
    status = models.CharField(
        max_length=24, choices=STATUS_CHOICES, default='placed'
    )
    total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if not self.code:
            candidate = generate_order_code()
            while Order.objects.filter(code=candidate).exists():
                candidate = str(random.randint(1000, 99999))
            self.code = candidate
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Order #{self.code} ({self.status})"


class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(
        Product, on_delete=models.SET_NULL, null=True, related_name='order_items'
    )
    product_name = models.CharField(max_length=120)
    quantity = models.DecimalField(max_digits=10, decimal_places=3)
    unit = models.CharField(max_length=16)
    price_at_order = models.DecimalField(max_digits=10, decimal_places=2)

    @property
    def line_total(self):
        return self.quantity * self.price_at_order

    def __str__(self):
        return f"{self.quantity} {self.unit} {self.product_name}"


class AdminAlert(models.Model):
    order = models.ForeignKey(
        Order, on_delete=models.CASCADE, related_name='alerts'
    )
    message = models.CharField(max_length=255)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return self.message
