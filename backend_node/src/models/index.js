// D:\KoPartnerV2\KoPartnerV2_New\backend_node\src\models\index.js

// Add Admin to models
const Admin = require('./Admin')(sequelize);

// ✅ Add ServicePlan
const ServicePlan = require('./ServicePlan')(sequelize);

module.exports = {
    // ... existing models
    Admin,
    ServicePlan,  // ✅ ADD THIS
    // ...
};