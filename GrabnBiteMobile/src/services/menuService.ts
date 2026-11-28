import { apiGetCached, apiRequest, createImageFormData, invalidateApiCache } from "./api";

export interface MenuItem {
  menuItemId: number;
  name: string;
  description: string;
  price: number;
  isAvailable: boolean;
  imageUrl: string | null;
  restaurantId: number;
  menuCategoryId: number;
}

export interface MenuCategory {
  menuCategoryId: number;
  name: string;
  description: string;
  restaurantId: number;
}

export interface CreateMenuItem {
  name: string;
  description: string;
  price: number;
  isAvailable: boolean;
  menuCategoryId: number;
}

export interface UpdateMenuItem {
  name: string;
  description: string;
  price: number;
  isAvailable: boolean;
}

export async function getRestaurantMenu(
  restaurantId: number,
): Promise<MenuItem[]> {
  return apiGetCached<MenuItem[]>(`/api/MenuItem/restaurant/${restaurantId}`);
}

export async function getMenuCategories(restaurantId: number): Promise<MenuCategory[]> {
  return apiGetCached<MenuCategory[]>(`/api/MenuCategory/restaurant/${restaurantId}`);
}

export async function createMenuItem(
  restaurantId: number,
  data: CreateMenuItem,
  token: string,
): Promise<MenuItem> {
  const created = await apiRequest(
    `/api/MenuItem/restaurant/${restaurantId}`,
    { method: "POST", body: JSON.stringify(data) },
    token,
  );
  invalidateApiCache(`/api/MenuItem/restaurant/${restaurantId}`);
  return created;
}

export async function updateMenuItem(
  restaurantId: number,
  menuItemId: number,
  data: UpdateMenuItem,
  token: string,
): Promise<MenuItem> {
  const updated = await apiRequest(
    `/api/MenuItem/restaurant/${restaurantId}/${menuItemId}`,
    { method: "PUT", body: JSON.stringify(data) },
    token,
  );
  invalidateApiCache(`/api/MenuItem/restaurant/${restaurantId}`);
  return updated;
}

export async function deleteMenuItem(
  restaurantId: number,
  menuItemId: number,
  token: string,
) {
  const deleted = await apiRequest(
    `/api/MenuItem/restaurant/${restaurantId}/${menuItemId}`,
    { method: "DELETE" },
    token,
  );
  invalidateApiCache(`/api/MenuItem/restaurant/${restaurantId}`);
  return deleted;
}

export interface CreateMenuCategory {
  name: string;
  description: string;
}

export interface UpdateMenuCategory {
  name: string;
  description: string;
}

export async function createMenuCategory(
  restaurantId: number,
  data: CreateMenuCategory,
  token: string,
): Promise<MenuCategory> {
  const created = await apiRequest(
    `/api/MenuCategory/restaurant/${restaurantId}`,
    { method: "POST", body: JSON.stringify(data) },
    token,
  );
  invalidateApiCache(`/api/MenuCategory/restaurant/${restaurantId}`);
  return created;
}

export async function updateMenuCategory(
  restaurantId: number,
  categoryId: number,
  data: UpdateMenuCategory,
  token: string,
): Promise<MenuCategory> {
  const updated = await apiRequest(
    `/api/MenuCategory/restaurant/${restaurantId}/${categoryId}`,
    { method: "PUT", body: JSON.stringify(data) },
    token,
  );
  invalidateApiCache(`/api/MenuCategory/restaurant/${restaurantId}`);
  return updated;
}

export async function deleteMenuCategory(
  restaurantId: number,
  categoryId: number,
  token: string,
): Promise<void> {
  await apiRequest(
    `/api/MenuCategory/restaurant/${restaurantId}/${categoryId}`,
    { method: "DELETE" },
    token,
  );
  invalidateApiCache(`/api/MenuCategory/restaurant/${restaurantId}`);
}

export async function uploadMenuItemImage(
  restaurantId: number,
  menuItemId: number,
  asset: { uri: string; name: string; type: string },
  token: string,
): Promise<MenuItem> {
  const formData = await createImageFormData(asset);

  const updated = await apiRequest(
    `/api/MenuItem/restaurant/${restaurantId}/${menuItemId}/image`,
    { method: "POST", body: formData },
    token,
  );
  invalidateApiCache(`/api/MenuItem/restaurant/${restaurantId}`);
  return updated;
}

export async function deleteMenuItemImage(
  restaurantId: number,
  menuItemId: number,
  token: string,
): Promise<MenuItem> {
  const updated = await apiRequest(
    `/api/MenuItem/restaurant/${restaurantId}/${menuItemId}/image`,
    { method: "DELETE" },
    token,
  );
  invalidateApiCache(`/api/MenuItem/restaurant/${restaurantId}`);
  return updated;
}
