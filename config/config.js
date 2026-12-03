// App configuration constants
const config = {
  PORT: process.env.PORT || 5000,
  //MONGO_URI: 'mongodb+srv://mongodblearning20_db_user:VuIlDHcuWTbwF14r@nakul.7aqwd0d.mongodb.net/EJS_MAP_23?appName=EJS_MAP_23',
  MONGO_URI: 'mongodb://localhost:27017',
  JWT_SECRET: 'family_guardian_secret_key_2026'
};

module.exports = config;
