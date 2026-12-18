import { mapRecipeRow } from './Recipe.js';

export async function loadMealRecipeCatalog(connection, meals, companyId) {
  const ids = [...new Set(meals.map((meal) => meal.recipe?._id ?? meal.recipe?.id ?? meal.recipe).filter(Boolean))];
  if (!ids.length) return new Map();
  const [rows] = await connection.query(`SELECT r.* FROM recipes r LEFT JOIN users u ON u.id=r.created_by
    WHERE r.id IN (${ids.map(() => '?').join(',')})${companyId ? " AND (r.visibility='shared' OR u.company_id=?)" : ''}`, [...ids, ...(companyId ? [companyId] : [])]);
  return new Map(rows.map((row) => [row.id, mapRecipeRow(row)]));
}
