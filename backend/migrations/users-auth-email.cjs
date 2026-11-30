"use strict";

const organizerTable = "organizer_requests";
const organizerReferences = [
  {
    column: "user_id",
    name: "organizer_requests_applicant_fk",
    onDelete: "CASCADE",
  },
  {
    column: "reviewed_by",
    name: "organizer_requests_reviewer_fk",
    onDelete: "SET NULL",
  },
];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const existingKeys = await queryInterface.getForeignKeyReferencesForTable(
        organizerTable,
        { transaction },
      );
      for (const { column, name, onDelete } of organizerReferences) {
        if (existingKeys.some((key) => key.columnName === column)) continue;
        await queryInterface.addConstraint(organizerTable, {
          name,
          fields: [column],
          type: "foreign key",
          references: { table: "usuario", field: "idUsuario" },
          onDelete,
          onUpdate: "CASCADE",
          transaction,
        });
      }
      await queryInterface.addColumn(
        "usuario",
        "email_verification_pending",
        { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        { transaction },
      );
      await queryInterface.addColumn(
        "usuario",
        "session_version",
        { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
        { transaction },
      );
      await queryInterface.createTable(
        "account_email_tokens",
        {
          user_id: {
            type: Sequelize.INTEGER,
            primaryKey: true,
            references: { model: "usuario", key: "idUsuario" },
            onDelete: "CASCADE",
          },
          purpose: { type: Sequelize.STRING(20), primaryKey: true },
          email: { type: Sequelize.STRING, allowNull: false },
          token_hash: {
            type: Sequelize.STRING(64),
            allowNull: false,
            unique: true,
          },
          issued_at: { type: Sequelize.DATE, allowNull: false },
          expires_at: { type: Sequelize.DATE, allowNull: false },
        },
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const existingKeys = await queryInterface.getForeignKeyReferencesForTable(
        organizerTable,
        { transaction },
      );
      for (const { name } of organizerReferences) {
        if (existingKeys.some((key) => key.constraintName === name)) {
          await queryInterface.removeConstraint(organizerTable, name, {
            transaction,
          });
        }
      }
      await queryInterface.dropTable("account_email_tokens", { transaction });
      await queryInterface.removeColumn("usuario", "session_version", {
        transaction,
      });
      await queryInterface.removeColumn(
        "usuario",
        "email_verification_pending",
        {
          transaction,
        },
      );
    });
  },
};
