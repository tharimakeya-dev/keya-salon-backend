import "dotenv/config";
import mongoose from "mongoose";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { connectDB } from "../config/db.js";
import { User } from "../models/User.js";
import { Service } from "../models/Service.js";

const SAMPLE_SERVICES = [
  {
    serviceName: "Signature Precision Haircut & Blowout",
    category: "Haircut & Styling",
    description:
      "Personalized consultation, precision scissor cut tailored to your face shape, relaxing scalp cleanse, and a sleek salon blowout finish.",
    price: 55,
    duration: 45,
    image:
      "https://images.unsplash.com/photo-1562322140-8baeececf3df?auto=format&fit=crop&w=900&q=80",
    status: "active",
  },
  {
    serviceName: "Dimensional Balayage Hair Coloring",
    category: "Hair Coloring",
    description:
      "Hand-painted sun-kissed highlights with custom gloss toning and bond-protecting conditioning treatment for effortless multi-dimensional shine.",
    price: 165,
    duration: 120,
    image:
      "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=900&q=80",
    status: "active",
  },
  {
    serviceName: "Keratin Smoothing & Deep Repair Treatment",
    category: "Hair Treatment",
    description:
      "Intensive protein-rich smoothing therapy that tames frizz, repairs heat damage, and leaves hair silky and manageable for weeks.",
    price: 130,
    duration: 90,
    image:
      "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=900&q=80",
    status: "active",
  },
  {
    serviceName: "HydraGlow Rejuvenating Facial",
    category: "Facial & Skincare",
    description:
      "Deep pore cleansing, gentle enzymatic exfoliation, botanical serum infusion, and soothing facial massage to restore luminous skin hydration.",
    price: 95,
    duration: 60,
    image:
      "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=900&q=80",
    status: "active",
  },
  {
    serviceName: "Soft Glam Event Makeup",
    category: "Makeup",
    description:
      "Long-wear, camera-ready makeup application using luxury skin prep, customized complexion blending, and subtle lash enhancement.",
    price: 110,
    duration: 60,
    image:
      "https://images.unsplash.com/photo-1487412947147-5cebf100ffc2?auto=format&fit=crop&w=900&q=80",
    status: "active",
  },
  {
    serviceName: "Luxury Gel Manicure & Spa Pedicure",
    category: "Manicure & Pedicure",
    description:
      "Complete nail shaping, cuticle care, exfoliating mineral soak, relaxing hand and foot massage, and chip-resistant high-gloss gel polish.",
    price: 75,
    duration: 75,
    image:
      "https://images.unsplash.com/photo-1604654894610-df63bc536371?auto=format&fit=crop&w=900&q=80",
    status: "active",
  },
  {
    serviceName: "Aromatherapy Full Body Relaxation Massage",
    category: "Spa & Massage",
    description:
      "Calming full-body massage with warm organic essential oils designed to release deep muscle tension and restore balance.",
    price: 120,
    duration: 75,
    image:
      "https://images.unsplash.com/photo-1544161515-4ab6ce6db874?auto=format&fit=crop&w=900&q=80",
    status: "active",
  },
  {
    serviceName: "Express Silk Press & Styling",
    category: "Haircut & Styling",
    description:
      "Moisturizing steam cleanse followed by heat-protected thermal styling for smooth, bouncy, lightweight movement.",
    price: 70,
    duration: 60,
    image:
      "https://images.unsplash.com/photo-1595476108010-b4d1f102b1b1?auto=format&fit=crop&w=900&q=80",
    status: "active",
  },
];

async function seed() {
  await connectDB();
  const db = mongoose.connection.db;

  const adminEmail = (process.env.ADMIN_EMAIL || "admin@keyasalon.com")
    .trim()
    .toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  const adminName = (process.env.ADMIN_NAME || "Keya Salon Admin").trim();

  if (adminPassword) {
    const existingAdmin = await User.findOne({ email: adminEmail }).lean();

    if (!existingAdmin) {
      const auth = betterAuth({
        database: mongodbAdapter(db),
        secret: process.env.JWT_SECRET || "seed-temporary-secret-32-characters",
        user: {
          modelName: "users",
          additionalFields: {
            role: {
              type: "string",
              defaultValue: "customer",
              input: false,
            },
            isBlocked: {
              type: "boolean",
              defaultValue: false,
              input: false,
            },
            phone: {
              type: "string",
              required: false,
            },
          },
        },
        emailAndPassword: {
          enabled: true,
          minPasswordLength: 6,
        },
      });

      await auth.api.signUpEmail({
        body: {
          name: adminName,
          email: adminEmail,
          password: adminPassword,
        },
      });

      console.log(`Created user account for ${adminEmail}`);
    }

    await User.updateOne(
      { email: adminEmail },
      { $set: { role: "admin", isBlocked: false, name: adminName } }
    );
    console.log(`Ensured admin role for ${adminEmail}`);
  } else {
    console.log(
      "Skipping admin creation: ADMIN_PASSWORD is not set in .env yet."
    );
  }

  const existingServiceCount = await Service.countDocuments();
  if (existingServiceCount === 0) {
    await Service.insertMany(SAMPLE_SERVICES);
    console.log(`Seeded ${SAMPLE_SERVICES.length} active salon services.`);
  } else {
    console.log(
      `Skipped service seeding: ${existingServiceCount} services already exist.`
    );
  }

  await mongoose.disconnect();
  console.log("Seed completed successfully.");
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
