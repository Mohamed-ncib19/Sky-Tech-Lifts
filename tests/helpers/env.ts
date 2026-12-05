// Runs before every integration test file: point the app at the test database.
import { config } from "dotenv";

config({ path: ".env.test", override: true, quiet: true });
