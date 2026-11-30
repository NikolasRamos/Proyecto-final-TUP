import {
  DataTypes,
  Model,
  type InferAttributes,
  type InferCreationAttributes,
} from "sequelize";

import database from "../config/database.js";

export type AccountEmailPurpose = "verify" | "reset";

export default class AccountEmailToken extends Model<
  InferAttributes<AccountEmailToken>,
  InferCreationAttributes<AccountEmailToken>
> {
  declare userId: number;
  declare purpose: AccountEmailPurpose;
  declare email: string;
  declare tokenHash: string;
  declare issuedAt: Date;
  declare expiresAt: Date;
}

AccountEmailToken.init(
  {
    userId: { type: DataTypes.INTEGER, primaryKey: true },
    purpose: { type: DataTypes.STRING(20), primaryKey: true },
    email: { type: DataTypes.STRING, allowNull: false },
    tokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    issuedAt: { type: DataTypes.DATE, allowNull: false },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
  },
  {
    sequelize: database,
    tableName: "account_email_tokens",
    timestamps: false,
    underscored: true,
  },
);
