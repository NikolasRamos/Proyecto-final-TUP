"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      // On a fresh database, user.cjs runs after the numbered migrations.
      // users-auth-email.cjs adds the foreign keys once usuario exists.
      const hasUsers = await queryInterface.tableExists("usuario", {
        transaction,
      });
      const userReference = hasUsers
        ? {
            references: { model: "usuario", key: "idUsuario" },
            onUpdate: "CASCADE",
          }
        : {};
      await queryInterface.createTable(
        "organizer_requests",
        {
          id: {
            type: Sequelize.INTEGER,
            primaryKey: true,
            autoIncrement: true,
            allowNull: false,
          },
          user_id: {
            type: Sequelize.INTEGER,
            allowNull: false,
            ...(hasUsers ? { ...userReference, onDelete: "CASCADE" } : {}),
          },
          message: { type: Sequelize.TEXT, allowNull: false },
          status: {
            type: Sequelize.STRING(12),
            allowNull: false,
            defaultValue: "pending",
          },
          reviewed_by: {
            type: Sequelize.INTEGER,
            allowNull: true,
            ...(hasUsers ? { ...userReference, onDelete: "SET NULL" } : {}),
          },
          reviewed_at: { type: Sequelize.DATE, allowNull: true },
          created_at: { type: Sequelize.DATE, allowNull: false },
          updated_at: { type: Sequelize.DATE, allowNull: false },
        },
        { transaction },
      );

      await queryInterface.addIndex("organizer_requests", ["user_id"], {
        name: "organizer_requests_one_pending",
        unique: true,
        where: { status: "pending" },
        transaction,
      });
      await queryInterface.addIndex("organizer_requests", ["status"], {
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable("organizer_requests", { transaction });
    });
  },
};
