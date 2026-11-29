"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(
        "tournaments",
        "free_for_all_win_method",
        { type: Sequelize.STRING(16), allowNull: true },
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE tournaments
         ADD CONSTRAINT tournaments_free_for_all_win_method_check
         CHECK (
           free_for_all_win_method IS NULL OR
           (modality = 'free_for_all' AND free_for_all_win_method IN ('points', 'elimination'))
         )`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn("tournaments", "free_for_all_win_method");
  },
};
