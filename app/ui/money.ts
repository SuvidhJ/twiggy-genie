/** How much of a cart is over the user's usual budget. Friends' dishes do not count. 0 when it fits. */
export function overBudget(items: { price: number; quantity: number; by: string | null }[], budget?: number | null) {
  const own = items.filter(item => !item.by).reduce((sum, item) => sum + item.price * item.quantity, 0);
  return budget ? Math.max(0, own - budget) : 0;
}
