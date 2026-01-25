import { createTRPCRouter, protectedProcedure } from "@/trpc/init";
import z from "zod/v3";
import prisma from "@/lib/db";
import { PAGINATION } from "@/config/constants";

export const agentRegistryRouter = createTRPCRouter({
  // Create a new Agent Registry entry
  
  create: protectedProcedure
    .input(
      z.object({
        workflowId: z.string(),
        workflowname: z.string(),
        agentDescription: z.string(),
        agentServices: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      return await prisma.agentRegistry.create({
        data: {
          workflowId: input.workflowId,
          workflowname: input.workflowname,
          agentDescription: input.agentDescription,
          agentServices: input.agentServices,
        },
      });
    }),

  // Get a single Agent Registry by its unique ID
  getOne: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input }) => {
      return await prisma.agentRegistry.findUniqueOrThrow({
        where: { id: input.id },
      });
    }),

  // Get multiple Agent Registries with pagination and search
  getMany: protectedProcedure
    .input(
      z.object({
        page: z.number().default(PAGINATION.DEFAULT_PAGE),
        pageSize: z
          .number()
          .min(PAGINATION.MIN_PAGE_SIZE)
          .max(PAGINATION.MAX_PAGE_SIZE)
          .default(PAGINATION.DEFAULT_PAGE_SIZE),
        search: z.string().default(""),
      })
    )
    .query(async ({ input }) => {
      const { page, pageSize, search } = input;

      const [items, totalCount] = await Promise.all([
        prisma.agentRegistry.findMany({
          skip: (page - 1) * pageSize,
          take: pageSize,
          where: {
            OR: [
              { workflowname: { contains: search, mode: "insensitive" } },
              { agentDescription: { contains: search, mode: "insensitive" } },
              { agentServices: { contains: search, mode: "insensitive" } },
            ],
          },
          orderBy: {
            workflowname: "asc",
          },
        }),
        prisma.agentRegistry.count({
          where: {
            OR: [
              { workflowname: { contains: search, mode: "insensitive" } },
              { agentDescription: { contains: search, mode: "insensitive" } },
              { agentServices: { contains: search, mode: "insensitive" } },
            ],
          },
        }),
      ]);

      const totalPages = Math.ceil(totalCount / pageSize);

      return {
        items,
        page,
        pageSize,
        totalCount,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      };
    }),

  // Update an existing Agent Registry
  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        workflowId: z.string().optional(),
        workflowname: z.string().optional(),
        agentDescription: z.string().optional(),
        agentServices: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const { id, ...data } = input;
      return await prisma.agentRegistry.update({
        where: { id },
        data,
      });
    }),

  // Delete an Agent Registry entry
  remove: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input }) => {
      return await prisma.agentRegistry.delete({
        where: { id: input.id },
      });
    }),
});