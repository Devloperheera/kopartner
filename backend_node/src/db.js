const { Sequelize } = require("sequelize");
const { settings } = require("./config");

function normalizeDatabaseUrl(url) {
  if (url.startsWith("mysql+aiomysql://")) return url.replace("mysql+aiomysql://", "mysql://");
  if (url.startsWith("sqlite:///")) return url.replace("sqlite:///", "sqlite:");
  return url;
}

const databaseUrl = normalizeDatabaseUrl(settings.DATABASE_URL);
const sequelizeOptions = {
  logging: settings.DEBUG ? console.log : false,
  pool: { max: 40, min: 2, acquire: 60000, idle: 10000, evict: 1000 },
  dialectOptions: databaseUrl !== "sqlite::memory:" && databaseUrl.startsWith("mysql")
    ? { connectTimeout: 10000 }
    : undefined,
  define: {
    underscored: true,
    timestamps: false,
    freezeTableName: true
  }
};

const sequelize = databaseUrl === "sqlite::memory:"
  ? new Sequelize({ dialect: "sqlite", storage: ":memory:", ...sequelizeOptions })
  : new Sequelize(databaseUrl, sequelizeOptions);

async function connectDatabase({ sync = false } = {}) {
  await sequelize.authenticate();
  if (sync) await sequelize.sync();
}

module.exports = { sequelize, connectDatabase };
