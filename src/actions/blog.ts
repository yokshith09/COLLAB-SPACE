"use server";

import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import { User, Blog } from "@/lib/models";
import { isValidObjectId } from "@/lib/auth-guards";
import { checkRateLimit } from "@/lib/rate-limit";
import { sanitizeStringArray } from "@/lib/validation";
import { revalidatePath } from "next/cache";

export async function createBlog(data: { title: string; content: string; tags: string[] }) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "Unauthorized" };

  if (typeof data?.title !== "string" || typeof data?.content !== "string") {
    return { error: "Invalid blog payload" };
  }
  const title = data.title.trim();
  const content = data.content.trim();
  if (!title || title.length > 150) {
    return { error: "Title must be between 1 and 150 characters" };
  }
  if (!content || content.length > 10000) {
    return { error: "Content must be between 1 and 10,000 characters" };
  }
  const tags = sanitizeStringArray(data.tags, {
    maxItems: 10,
    maxItemLength: 30,
    dedupeCaseInsensitive: true,
  });

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const rateLimit = checkRateLimit(`blog:${user._id.toString()}`, 10, 60 * 60 * 1000);
  if (!rateLimit.allowed) {
    return { error: `Too many posts. Please wait ${rateLimit.retryAfterSeconds}s and try again.` };
  }

  const blog = await Blog.create({
    title,
    content,
    tags,
    authorId: user._id,
  });

  revalidatePath("/blogs");
  return { id: blog._id.toString() };
}

export async function likeBlog(blogId: string) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { error: "Unauthorized" };
  if (!isValidObjectId(blogId)) return { error: "Invalid blog ID" };

  await connectDB();
  const user = await User.findOne({ email: session?.user?.email });
  if (!user) return { error: "User not found" };

  const removed = await Blog.findOneAndUpdate(
    { _id: blogId, likes: user._id },
    { $pull: { likes: user._id } },
    { new: true }
  );
  if (removed) {
    revalidatePath("/blogs");
    return { success: true, liked: false };
  }

  const added = await Blog.findOneAndUpdate(
    { _id: blogId },
    { $addToSet: { likes: user._id } },
    { new: true }
  );
  if (!added) return { error: "Blog not found" };

  revalidatePath("/blogs");
  return { success: true, liked: true };
}
