import { DataTypes, Model } from "sequelize";

import database from "../config/database.js";

class TournamentInitialDraw extends Model {}

TournamentInitialDraw.init(
  {
    tournamentId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
      field: "tournament_id",
    },
    draw: { type: DataTypes.JSONB, allowNull: false },
  },
  {
    sequelize: database,
    modelName: "TournamentInitialDraw",
    tableName: "tournament_initial_draws",
    underscored: true,
    updatedAt: false,
  },
);

export default TournamentInitialDraw;
