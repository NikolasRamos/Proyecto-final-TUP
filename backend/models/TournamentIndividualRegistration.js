import { DataTypes, Model } from "sequelize";

import database from "../config/database.js";

class TournamentIndividualRegistration extends Model {}

TournamentIndividualRegistration.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    tournamentId: { type: DataTypes.INTEGER, allowNull: false },
    userId: { type: DataTypes.INTEGER, allowNull: false },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "registered",
      validate: { isIn: [["registered", "withdrawn"]] },
    },
  },
  {
    sequelize: database,
    modelName: "TournamentIndividualRegistration",
    tableName: "tournament_individual_registrations",
    underscored: true,
  },
);

export default TournamentIndividualRegistration;
