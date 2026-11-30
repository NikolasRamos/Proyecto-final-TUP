import { DataTypes, Model } from "sequelize";

import database from "../config/database.js";

class OrganizerRequest extends Model {}

OrganizerRequest.init(
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.INTEGER, allowNull: false },
    message: { type: DataTypes.TEXT, allowNull: false },
    status: {
      type: DataTypes.STRING(12),
      allowNull: false,
      defaultValue: "pending",
      validate: { isIn: [["pending", "accepted", "rejected"]] },
    },
    reviewedBy: { type: DataTypes.INTEGER, allowNull: true },
    reviewedAt: { type: DataTypes.DATE, allowNull: true },
  },
  {
    sequelize: database,
    tableName: "organizer_requests",
    underscored: true,
  },
);

export default OrganizerRequest;
