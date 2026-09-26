/**
 * Creates the demo workplace from the design. Safe to run repeatedly.
 *   npm run seed
 */
import mongoose from 'mongoose';
import { DEMO_SUMMARY, seedDemo } from './demo-data.js';

await mongoose.connect(process.env.MONGODB_URI);
await seedDemo();
console.log(DEMO_SUMMARY);
await mongoose.disconnect();
