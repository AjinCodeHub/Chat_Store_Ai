from django.utils.text import slugify
from rest_framework import serializers
from .models import Category, Product, ProductAlias, StoreSettings


class StoreSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = StoreSettings
        fields = [
            'id',
            'store_name',
            'tagline',
            'logo',
            'welcome_message',
            'delivery_message',
            'currency_symbol',
            'cod_enabled',
            'digital_payment_enabled',
            'auto_save_voice',
            'contact_phone',
            'contact_email',
            'updated_at',
        ]
        read_only_fields = ['id', 'updated_at']


class CategorySerializer(serializers.ModelSerializer):
    slug = serializers.SlugField(required=False, allow_blank=True)

    class Meta:
        model = Category
        fields = ['id', 'name', 'slug', 'description', 'created_at']
        read_only_fields = ['id', 'created_at']

    def validate(self, attrs):
        if not attrs.get('slug') and attrs.get('name'):
            attrs['slug'] = slugify(attrs['name'])
        return attrs


class ProductAliasSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductAlias
        fields = ['id', 'text', 'language']


class ProductSerializer(serializers.ModelSerializer):
    aliases = ProductAliasSerializer(many=True, required=False)
    category_name = serializers.CharField(source='category.name', read_only=True)
    in_stock = serializers.BooleanField(read_only=True)

    class Meta:
        model = Product
        fields = [
            'id',
            'name',
            'category',
            'category_name',
            'price',
            'unit',
            'stock',
            'image',
            'is_available',
            'needs_price',
            'in_stock',
            'aliases',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'in_stock']

    def validate_stock(self, value):
        if value < 0:
            raise serializers.ValidationError('Stock cannot be negative.')
        return value

    def validate_price(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError('Price cannot be negative.')
        return value

    def create(self, validated_data):
        aliases_data = validated_data.pop('aliases', [])
        if validated_data.get('price') is None:
            validated_data['needs_price'] = True
        else:
            validated_data['needs_price'] = False
        product = Product.objects.create(**validated_data)
        self._sync_aliases(product, aliases_data)
        return product

    def update(self, instance, validated_data):
        aliases_data = validated_data.pop('aliases', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if 'price' in validated_data:
            instance.needs_price = instance.price is None
        instance.save()
        if aliases_data is not None:
            instance.aliases.all().delete()
            self._sync_aliases(instance, aliases_data)
        return instance

    @staticmethod
    def _sync_aliases(product, aliases_data):
        seen = set()
        for item in aliases_data:
            text = (item.get('text') or '').strip()
            lang = item.get('language') or 'en'
            if text and text.lower() not in seen:
                seen.add(text.lower())
                ProductAlias.objects.create(product=product, text=text, language=lang)

