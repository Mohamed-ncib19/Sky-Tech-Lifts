// Runs before every test file: point the app at the test database, never at
// the development one.
import { config } from "dotenv";

config({ path: ".env.test", override: true, quiet: true });
// Lets a test count the SQL statements a read sends (tests/helpers/queries.ts).
process.env.DB_QUERY_EVENTS = "1";
