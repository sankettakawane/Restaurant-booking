import * as tableService from '../services/table.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const list = asyncHandler(async (req, res) => {
  const tables = await tableService.listRestaurantTables(req.params.restaurantId, req.user);
  return sendSuccess(res, { tables }, 200);
});

export const create = asyncHandler(async (req, res) => {
  const table = await tableService.createTable(req.params.restaurantId, req.user, req.body);
  return sendSuccess(res, { table }, 201);
});

export const update = asyncHandler(async (req, res) => {
  const table = await tableService.updateTable(
    req.params.restaurantId,
    req.params.tableId,
    req.user,
    req.body
  );
  return sendSuccess(res, { table }, 200);
});

export const updateStatus = asyncHandler(async (req, res) => {
  const table = await tableService.setTableStatus(
    req.params.restaurantId,
    req.params.tableId,
    req.user,
    req.body.isActive
  );
  return sendSuccess(res, { table }, 200);
});

export const remove = asyncHandler(async (req, res) => {
  const result = await tableService.deleteTable(
    req.params.restaurantId,
    req.params.tableId,
    req.user
  );
  return sendSuccess(res, result, 200);
});
