const app = require('../backend/src/app');

function printRoutes(routes, prefix = '') {
  routes.forEach(route => {
    if (route.route) {
      const methods = Object.keys(route.route.methods).join(',').toUpperCase();
      console.log(`${methods} ${prefix}${route.route.path}`);
    } else if (route.name === 'router' && route.handle.stack) {
      let newPrefix = prefix;
      if (route.regexp) {
        // Simple regex to string conversion for path matching
        const match = route.regexp.toString().match(/^\/\^\\(\/\w+)/);
        if (match) {
          newPrefix += match[1];
        }
      }
      printRoutes(route.handle.stack, newPrefix);
    }
  });
}

if (app._router && app._router.stack) {
  printRoutes(app._router.stack);
} else {
  console.log("No router stack found.");
}
