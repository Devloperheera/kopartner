const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    const Admin = sequelize.define('Admin', {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        username: {
            type: DataTypes.STRING(50),
            allowNull: false,
            unique: true,
            validate: {
                len: [3, 50]
            }
        },
        email: {
            type: DataTypes.STRING(100),
            allowNull: false,
            unique: true,
            validate: {
                isEmail: true
            }
        },
        hashed_password: {
            type: DataTypes.STRING(255),
            allowNull: false
        },
        is_active: {
            type: DataTypes.BOOLEAN,
            defaultValue: true
        },
        last_login: {
            type: DataTypes.DATE,
            allowNull: true
        },
        reset_otp: {
            type: DataTypes.STRING(6),
            allowNull: true
        },
        reset_otp_expires: {
            type: DataTypes.DATE,
            allowNull: true
        },
        reset_otp_attempts: {
            type: DataTypes.INTEGER,
            defaultValue: 0
        }
    }, {
        tableName: 'admins', // ✅ Changed from 'Admins' to 'admins'
        timestamps: true,
        indexes: [
            { fields: ['email'] },
            { fields: ['username'] }
        ]
    });

    return Admin;
};