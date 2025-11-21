// Script to fix all 'error: any' occurrences in routes.ts
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

const routesPath = join(process.cwd(), 'server', 'routes.ts');
let content = readFileSync(routesPath, 'utf-8');

// Replace all 'catch (error: any)' with 'catch (error)'
content = content.replace(/catch \(error: any\)/g, 'catch (error)');

// Fix all the simple error handlers that just re-throw
content = content.replace(
    /} catch \(error\) {\s+res\.status\(400\)\.json\({ message: error\.message }\);\s+}/g,
    `} catch (error) {
      if (error instanceof Error) {
        throw new ValidationError(error.message);
      }
      throw new ValidationError('Request failed');
    }`
);

content = content.replace(
    /} catch \(error\) {\s+res\.status\(500\)\.json\({ message: error\.message }\);\s+}/g,
    `} catch (error) {
      throw new Error('Request failed');
    }`
);

content = content.replace(
    /} catch \(error\) {\s+return res\.status\(400\)\.json\({ message: error\.message }\);\s+}/g,
    `} catch (error) {
      if (error instanceof Error) {
        throw new ValidationError(error.message);
      }
      throw new ValidationError('Request failed');
    }`
);

writeFileSync(routesPath, content, 'utf-8');
console.log('✅ Fixed error handling in routes.ts');
