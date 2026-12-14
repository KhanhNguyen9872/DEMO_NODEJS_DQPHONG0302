const SwaggerParser = require('@apidevtools/swagger-parser');
const openapi = require('./openapi');

SwaggerParser.validate(openapi, { resolve: { external: false } })
  .then(() => console.log('OpenAPI hợp lệ về cấu trúc và tham chiếu.'))
  .catch(err => {
    console.error(err.message);
    process.exitCode = 1;
  });
