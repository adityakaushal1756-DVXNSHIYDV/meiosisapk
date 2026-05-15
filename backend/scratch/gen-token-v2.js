const jwt = require('jsonwebtoken');
const JWT_SECRET = "meiosis_secure_access_token_7721_prv";

const token = jwt.sign({ id: 'test-doctor-id', doctorId: 'test-doctor-id' }, JWT_SECRET);
console.log(token);
