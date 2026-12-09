from rest_framework import serializers
from .models import AdminAlert, Order, OrderItem


class OrderItemSerializer(serializers.ModelSerializer):
    line_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = OrderItem
        fields = ['id', 'product', 'product_name', 'quantity', 'unit', 'price_at_order', 'line_total']


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = [
            'id',
            'code',
            'address',
            'phone',
            'payment_method',
            'payment_status',
            'status',
            'total',
            'items',
            'created_at',
            'updated_at',
        ]


class AdminAlertSerializer(serializers.ModelSerializer):
    order_code = serializers.CharField(source='order.code', read_only=True)

    class Meta:
        model = AdminAlert
        fields = ['id', 'order', 'order_code', 'message', 'is_read', 'created_at']

