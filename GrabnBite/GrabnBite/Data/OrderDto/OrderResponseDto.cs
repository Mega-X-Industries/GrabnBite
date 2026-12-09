namespace GrabnBite.DTOs.Order
{
    public class OrderResponseDto
    {
        public int OrderId { get; set; }

        public DateTime OrderDate { get; set; }

        public string Status { get; set; } = string.Empty;

        public decimal TotalAmount { get; set; }

        public int UserId { get; set; }

        public int RestaurantId { get; set; }

        public int DeliveryAddressId { get; set; }

        public int? DeliveryId { get; set; }

        public decimal RestaurantLatitude { get; set; }

        public decimal RestaurantLongitude { get; set; }

        public double DeliveryLatitude { get; set; }

        public double DeliveryLongitude { get; set; }

        public string? PaymentStatus { get; set; }

        public string? PaymentMethod { get; set; }

        public List<OrderItemResponseDto> OrderItems { get; set; } = new();
    }
}