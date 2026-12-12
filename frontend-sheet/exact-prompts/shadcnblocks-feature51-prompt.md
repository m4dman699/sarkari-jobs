# Feature 51

Three tab triggers with circular icon wells, headings, and blurbs swap a large feature image; triggers stack vertically on small screens and align in a row from medium widths up.

- ID: feature51
- Type: block
- Access: free
- Groups: feature
- URL: https://www.shadcnblocks.com/block/feature51

## Install with the shadcn CLI

Add the Shadcnblocks registry to `components.json`:

```json
{
  "registries": {
    "@shadcnblocks": "https://www.shadcnblocks.com/r/{style}/{name}"
  }
}
```

Then install this block:

```bash
npx shadcn@latest add @shadcnblocks/feature51
```

Pro, Premium, and Elite items need a `SHADCNBLOCKS_API_KEY` and an Authorization header on the registry. See https://www.shadcnblocks.com/docs/shadcn-cli/overview

## Install with an LLM (MCP)

1. Initialize the shadcn MCP server in your editor:
   `pnpm dlx shadcn@latest mcp init --client cursor`
2. Keep the `@shadcnblocks` registry in `components.json` (same as above).
3. Ask your assistant to install this item, for example:
   - Install the feature51 block from shadcnblocks using the shadcn CLI
   - Add @shadcnblocks/feature51

MCP docs: https://www.shadcnblocks.com/docs/shadcn-mcp/overview

## Task

Add this block to the current project.

Prefer the shadcn CLI above. Set `"style": "radix-vega"` in components.json to get the Radix UI version shown below; the CLI installs the matching shadcn/ui dependencies (tabs) automatically.

If the CLI is unavailable, create `components/feature51.tsx` with the source below (written for Radix UI), add any shadcn/ui components it imports with `npx shadcn@latest add <name>`, and keep the `@/` import aliases from components.json.

Then render `<Feature51 />` where it belongs and replace placeholder content with real data. Do not change the visual design unless asked.

## Source (Radix UI)

```tsx
import { Cog, Lightbulb, ListChecks } from "lucide-react";
import { cn } from "cn";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
interface Feature {
  id: string;
  icon: React.ReactNode;
  heading: string;
  description: string;
  image: string;
  url: string;
  isDefault: boolean;
}

interface Feature51Props {
  features: Feature[];
  className?: string;
}

const Feature51 = ({
  features = [
    {
      id: "feature-1",
      heading: "Research",
      icon: <Lightbulb className="size-4" />,

      description:
        "Discover the powerful features that make our platform stand out from the rest.",
      image:
        "https://cdn.shadcnblocks.com/shadcnblocks/block/placeholder-1.svg",
      url: "https://shadcnblocks.com",
      isDefault: true,
    },
    {
      id: "feature-2",
      icon: <ListChecks className="size-4" />,

      heading: "Refine",
      description:
        "Built with the latest technology and designed for maximum productivity.",
      image:
        "https://cdn.shadcnblocks.com/shadcnblocks/block/placeholder-2.svg",
      url: "https://shadcnblocks.com",
      isDefault: false,
    },
    {
      id: "feature-3",
      icon: <Cog className="size-4" />,
      heading: "Build",
      description:
        "Create amazing experiences with our comprehensive toolkit and resources.",
      image:
        "https://cdn.shadcnblocks.com/shadcnblocks/block/placeholder-3.svg",
      url: "https://shadcnblocks.com",
      isDefault: false,
    },
  ],
  className,
}: Feature51Props) => {
  const defaultTab =
    features.find((tab) => tab.isDefault)?.id || features[0].id;

  return (
    <section className={cn("py-32", className)}>
      <div className="container">
        <Tabs defaultValue={defaultTab} className="p-0">
          <TabsList className="flex w-full flex-col gap-2 bg-background p-0 group-data-horizontal/tabs:h-auto md:flex-row">
            {features.map((tab) => {
              return (
                <TabsTrigger
                  key={tab.id}
                  value={tab.id}
                  className={`group flex w-full flex-col items-start justify-start gap-1 rounded-md border border-border p-4 text-left whitespace-normal shadow-none transition-opacity duration-200 hover:border group-data-[variant=default]/tabs-list:data-active:border-primary group-data-[variant=default]/tabs-list:data-active:shadow-none ${
                    tab.isDefault ? "" : ""
                  }`}
                >
                  <div className="flex items-center gap-2 md:flex-col md:items-start lg:gap-4">
                    {tab.icon && (
                      <span className="flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground lg:size-10">
                        {tab.icon}
                      </span>
                    )}
                    <p className="text-lg font-semibold transition-opacity duration-200">
                      {tab.heading}
                    </p>
                  </div>
                  <p className="font-normal text-muted-foreground transition-opacity duration-200 md:block">
                    {tab.description}
                  </p>
                </TabsTrigger>
              );
            })}
          </TabsList>
          {features.map((tab) => (
            <TabsContent
              key={tab.id}
              value={tab.id}
              className="transition-opacity duration-300"
            >
              <img
                src={tab.image}
                alt={tab.heading}
                className="aspect-video w-full rounded-md border border-border object-cover transition-opacity duration-300"
              />
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </section>
  );
};

export { Feature51 };
```

