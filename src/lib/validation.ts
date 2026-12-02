import { z } from "zod";

export const loginSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("admin"),
    email: z.string().email(),
    password: z.string().min(1),
    shopSlug: z.string().min(1).default("cabelleros"),
  }),
  z.object({
    type: z.literal("barber"),
    pinCode: z.string().min(1),
    shopSlug: z.string().min(1).default("cabelleros"),
  }),
]);

export const barberCreateSchema = z.object({
  name: z.string().min(1),
  email: z.string().email().nullable().optional(),
  pinCode: z.string().min(4),
  salaryType: z.enum(["percentage", "fixed"]).optional(),
  salaryValue: z.coerce.number().nonnegative().optional(),
});

export const barberUpdateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).optional(),
  email: z.string().email().nullable().optional(),
  pinCode: z.string().min(4).optional(),
  salaryType: z.enum(["percentage", "fixed"]).optional(),
  salaryValue: z.coerce.number().nonnegative().optional(),
});

export const serviceCreateSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  durationMins: z.coerce.number().int().positive().optional(),
  price: z.coerce.number().positive(),
});

export const cutCreateSchema = z.object({
  barberId: z.string().min(1).optional(),
  serviceId: z.string().min(1),
  paymentMethod: z.enum(["cash", "transfer"]).default("cash"),
});
