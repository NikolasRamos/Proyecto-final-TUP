"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        "tournament_individual_registrations",
        {
          id: {
            type: Sequelize.INTEGER,
            autoIncrement: true,
            primaryKey: true,
          },
          tournament_id: {
            type: Sequelize.INTEGER,
            allowNull: false,
            references: { model: "tournaments", key: "id" },
            onDelete: "CASCADE",
          },
          user_id: { type: Sequelize.INTEGER, allowNull: false },
          status: {
            type: Sequelize.STRING(20),
            allowNull: false,
            defaultValue: "registered",
          },
          created_at: { type: Sequelize.DATE, allowNull: false },
          updated_at: { type: Sequelize.DATE, allowNull: false },
        },
        { transaction },
      );
      await queryInterface.addConstraint(
        "tournament_individual_registrations",
        {
          fields: ["tournament_id", "user_id"],
          type: "unique",
          name: "tournament_individual_registrations_tournament_user_unique",
          transaction,
        },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable("tournament_individual_registrations");
  },
};
