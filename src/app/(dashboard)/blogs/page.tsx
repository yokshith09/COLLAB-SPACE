import type mongoose from "mongoose";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongoose";
import { User, Blog } from "@/lib/models";
import { BlogFeed } from "@/components/blogs/blog-feed";
import { RecentTrends } from "@/components/blogs/recent-trends";

interface LeanUserId {
  _id: mongoose.Types.ObjectId;
}

interface PopulatedAuthor {
  _id: mongoose.Types.ObjectId;
  name?: string;
  avatar?: string;
}

interface RawBlog {
  _id: mongoose.Types.ObjectId;
  title: string;
  content: string;
  tags?: string[];
  likes?: mongoose.Types.ObjectId[];
  createdAt: Date;
  authorId: PopulatedAuthor | null;
}

export default async function BlogsPage() {
  const session = await auth();
  await connectDB();

  let currentUser: LeanUserId | null = null;
  if (session?.user?.email) {
    currentUser = (await User.findOne({ email: session.user.email })
      .select("_id")
      .lean()) as LeanUserId | null;
  }

  const rawBlogs = (await Blog.find()
    .sort({ createdAt: -1 })
    .limit(50)
    .populate("authorId", "name avatar")
    .lean()) as unknown as RawBlog[];

  const currentUserId = currentUser?._id?.toString();

  const blogs = rawBlogs.map((b) => {
    const likes = b.likes || [];
    return {
      id: b._id.toString(),
      title: b.title,
      content: b.content,
      tags: b.tags || [],
      likesCount: likes.length,
      hasLiked: currentUserId
        ? likes.some((id) => id.toString() === currentUserId)
        : false,
      createdAt: b.createdAt,
      author: {
        id: b.authorId?._id?.toString() || "",
        name: b.authorId?.name || "Deleted User",
        avatar: b.authorId?.avatar,
      },
    };
  });

  // Simple trends algorithm: count tag frequency in the latest blogs
  const tagCounts = new Map<string, number>();
  blogs.forEach((b) => {
    b.tags.forEach((t: string) => {
      tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
    });
  });
  const trends = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, count]) => ({ name, count }));

  return (
    <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-8">
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">Community Blogs</h1>
        <BlogFeed initialBlogs={blogs} />
      </div>
      <div>
        <RecentTrends trends={trends} />
      </div>
    </div>
  );
}
