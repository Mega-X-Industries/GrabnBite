using GrabnBite.Data;
using GrabnBite.DTOs.Menu;
using GrabnBite.Models.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace GrabnBite.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class MenuCategoryController : ControllerBase
    {
        private readonly AppDbContext _context;

        public MenuCategoryController(AppDbContext context)
        {
            _context = context;
        }

        private int? GetCurrentUserId()
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);

            return int.TryParse(claim, out var userId)
                ? userId
                : null;
        }


// ============================================================
// CREATE CATEGORY
// ============================================================
[Authorize(Roles = "Restaurant,Admin")]
        [HttpPost("restaurant/{restaurantId}")]
        public async Task<IActionResult> CreateCategory(
            int restaurantId,
            CreateMenuCategoryDto dto)
        {
            if (restaurantId <= 0)
            {
                return BadRequest("A valid restaurantId is required.");
            }

            if (string.IsNullOrWhiteSpace(dto.Name))
            {
                return BadRequest("Category name is required.");
            }

            var restaurant = await _context.Restaurants
                .FirstOrDefaultAsync(r =>
                    r.RestaurantId == restaurantId);

            if (restaurant == null)
            {
                return NotFound("Restaurant not found.");
            }

            var currentUserId = GetCurrentUserId();

            if (currentUserId == null)
            {
                return Unauthorized();
            }

            if (User.IsInRole("Restaurant") &&
                restaurant.UserId != currentUserId.Value)
            {
                return Forbid();
            }

            if (!restaurant.IsApproved)
            {
                return BadRequest(
                    "This restaurant has not been approved yet.");
            }

            var category = new MenuCategory
            {
                Name = dto.Name.Trim(),
                Description = dto.Description?.Trim() ?? string.Empty,
                RestaurantId = restaurant.RestaurantId
            };

            _context.MenuCategories.Add(category);

            await _context.SaveChangesAsync();

            var response = new MenuCategoryResponseDto
            {
                MenuCategoryId = category.MenuCategoryId,
                Name = category.Name,
                Description = category.Description ?? string.Empty,
                RestaurantId = category.RestaurantId
            };

            return CreatedAtAction(
                nameof(GetCategory),
                new { id = category.MenuCategoryId },
                response);
        }

        // ============================================================
        // GET ALL CATEGORIES
        // ============================================================
        [AllowAnonymous]
        [HttpGet]
        public async Task<IActionResult> GetCategories()
        {
            var response = await _context.MenuCategories
                .AsNoTracking()
                .Select(c => new MenuCategoryResponseDto
                {
                    MenuCategoryId = c.MenuCategoryId,
                    Name = c.Name,
                    Description = c.Description,
                    RestaurantId = c.RestaurantId
                })
                .ToListAsync();

            return Ok(response);
        }

        // Fetch only the categories needed by a single restaurant's menu.
        [AllowAnonymous]
        [HttpGet("restaurant/{restaurantId}")]
        public async Task<IActionResult> GetRestaurantCategories(int restaurantId)
        {
            if (restaurantId <= 0)
            {
                return BadRequest("A valid restaurantId is required.");
            }

            var response = await _context.MenuCategories
                .AsNoTracking()
                .Where(c => c.RestaurantId == restaurantId)
                .Select(c => new MenuCategoryResponseDto
                {
                    MenuCategoryId = c.MenuCategoryId,
                    Name = c.Name,
                    Description = c.Description,
                    RestaurantId = c.RestaurantId
                })
                .ToListAsync();

            return Ok(response);
        }

        // ============================================================
        // GET ONE CATEGORY
        // ============================================================

        [AllowAnonymous]
        [HttpGet("{id}")]
        public async Task<IActionResult> GetCategory(int id)
        {
            var category = await _context.MenuCategories
                .FirstOrDefaultAsync(c =>
                    c.MenuCategoryId == id);

            if (category == null)
            {
                return NotFound("Menu category not found.");
            }

            var response = new MenuCategoryResponseDto
            {
                MenuCategoryId = category.MenuCategoryId,
                Name = category.Name,
                Description = category.Description ?? string.Empty,
                RestaurantId = category.RestaurantId
            };

            return Ok(response);
        }

        // ============================================================
        // UPDATE CATEGORY
        // ============================================================
        [Authorize(Roles = "Restaurant,Admin")]
        [HttpPut("restaurant/{restaurantId}/{id}")]
        public async Task<IActionResult> UpdateCategory(
            int restaurantId,
            int id,
            UpdateMenuCategoryDto dto)
        {
            if (restaurantId <= 0)
            {
                return BadRequest("A valid restaurantId is required.");
            }

            if (string.IsNullOrWhiteSpace(dto.Name))
            {
                return BadRequest("Category name is required.");
            }

            var currentUserId = GetCurrentUserId();

            if (currentUserId == null)
            {
                return Unauthorized();
            }

            var restaurant = await _context.Restaurants
                .FirstOrDefaultAsync(r => r.RestaurantId == restaurantId);

            if (restaurant == null)
            {
                return NotFound("Restaurant not found.");
            }

            if (User.IsInRole("Restaurant") &&
                restaurant.UserId != currentUserId.Value)
            {
                return Forbid();
            }

            var category = await _context.MenuCategories
                .FirstOrDefaultAsync(c =>
                    c.MenuCategoryId == id &&
                    c.RestaurantId == restaurantId);

            if (category == null)
            {
                return NotFound(
                    "Menu category not found for this restaurant.");
            }

            category.Name = dto.Name.Trim();
            category.Description = dto.Description?.Trim() ?? string.Empty;

            await _context.SaveChangesAsync();

            var response = new MenuCategoryResponseDto
            {
                MenuCategoryId = category.MenuCategoryId,
                Name = category.Name,
                Description = category.Description ?? string.Empty,
                RestaurantId = category.RestaurantId
            };

            return Ok(response);
        }

        // ============================================================
        // DELETE CATEGORY
        // ============================================================

        [Authorize(Roles = "Restaurant,Admin")]
        [HttpDelete("restaurant/{restaurantId}/{id}")]
        public async Task<IActionResult> DeleteCategory(
            int restaurantId,
            int id)
        {
            if (restaurantId <= 0)
            {
                return BadRequest("A valid restaurantId is required.");
            }

            var currentUserId = GetCurrentUserId();

            if (currentUserId == null)
            {
                return Unauthorized();
            }

            var restaurant = await _context.Restaurants
                .FirstOrDefaultAsync(r => r.RestaurantId == restaurantId);

            if (restaurant == null)
            {
                return NotFound("Restaurant not found.");
            }

            if (User.IsInRole("Restaurant") &&
                restaurant.UserId != currentUserId.Value)
            {
                return Forbid();
            }

            var category = await _context.MenuCategories
                .FirstOrDefaultAsync(c =>
                    c.MenuCategoryId == id &&
                    c.RestaurantId == restaurantId);

            if (category == null)
            {
                return NotFound(
                    "Menu category not found for this restaurant.");
            }

            _context.MenuCategories.Remove(category);

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Menu category deleted successfully."
            });
        }
    }
}