"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(
        "tournaments",
        "is_archived",
        {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: false,
        },
        { transaction },
      );
      await queryInterface.addColumn(
        "tournaments",
        "archive_record",
        {
          type: Sequelize.JSONB,
          allowNull: true,
        },
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeColumn("tournaments", "archive_record", {
        transaction,
      });
      await queryInterface.removeColumn("tournaments", "is_archived", {
        transaction,
      });
    });
  },
};
