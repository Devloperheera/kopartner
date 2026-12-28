/**
 * Service Plan Model - Membership & Service Plans
 */

const { DataTypes } = require('sequelize');
const { randomUUID } = require('crypto');

module.exports = (sequelize) => {
  const ServicePlan = sequelize.define('ServicePlan', {
    id: {
      type: DataTypes.STRING(36),
      primaryKey: true,
      defaultValue: () => randomUUID(),
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    price: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0,
    },
    currency: {
      type: DataTypes.STRING(5),
      allowNull: false,
      defaultValue: '₹',
    },
    billing_period: {
      type: DataTypes.ENUM('monthly', 'yearly', 'one-time'),
      allowNull: false,
      defaultValue: 'monthly',
    },
    features: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: [],
    },
    limitations: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: [],
    },
    is_popular: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    color: {
      type: DataTypes.STRING(50),
      allowNull: true,
      defaultValue: 'from-purple-600 to-pink-600',
    },
    icon: {
      type: DataTypes.STRING(50),
      allowNull: true,
      defaultValue: 'Rocket',
    },
    display_order: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  }, {
    tableName: 'service_plans',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  });

  return ServicePlan;
};