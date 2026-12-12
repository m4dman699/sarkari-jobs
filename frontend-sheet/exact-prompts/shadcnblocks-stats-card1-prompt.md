# Stats Card 1

A compact metric card displaying a value with trend indicator showing percentage change and direction.

- ID: stats-card1
- Type: block
- Access: free
- Groups: stats-card
- URL: https://www.shadcnblocks.com/block/stats-card1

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
npx shadcn@latest add @shadcnblocks/stats-card1
```

Pro, Premium, and Elite items need a `SHADCNBLOCKS_API_KEY` and an Authorization header on the registry. See https://www.shadcnblocks.com/docs/shadcn-cli/overview

## Install with an LLM (MCP)

1. Initialize the shadcn MCP server in your editor:
   `pnpm dlx shadcn@latest mcp init --client cursor`
2. Keep the `@shadcnblocks` registry in `components.json` (same as above).
3. Ask your assistant to install this item, for example:
   - Install the stats-card1 block from shadcnblocks using the shadcn CLI
   - Add @shadcnblocks/stats-card1

MCP docs: https://www.shadcnblocks.com/docs/shadcn-mcp/overview

## Task

Add this block to the current project.

Prefer the shadcn CLI above. Set `"style": "radix-vega"` in components.json to get the Radix UI version shown below; the CLI installs the matching shadcn/ui dependencies (card) automatically.

If the CLI is unavailable, create `components/stats-card1.tsx` with the source below (written for Radix UI), add any shadcn/ui components it imports with `npx shadcn@latest add <name>`, and keep the `@/` import aliases from components.json.

Then render `<StatsCard1 />` where it belongs and replace placeholder content with real data. Do not change the visual design unless asked.

## Source (Radix UI)

```tsx
import { TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "cn";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
interface StatsCard1Props {
  title?: string;
  value?: string;
  change?: number;
  changeLabel?: string;
  className?: string;
}

const StatsCard1 = ({
  title = "Total Revenue",
  value = "$45,231.89",
  change = 20.1,
  changeLabel = "from last month",
  className,
}: StatsCard1Props) => {
  const isPositive = change >= 0;

  return (
    <Card className={cn("w-full max-w-xs", className)}>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-bold">{value}</div>
        <div className="mt-1 flex items-center gap-1 text-sm">
          {isPositive ? (
            <TrendingUp className="size-4 text-green-500" />
          ) : (
            <TrendingDown className="size-4 text-red-500" />
          )}
          <span className={isPositive ? "text-green-500" : "text-red-500"}>
            {isPositive ? "+" : ""}
            {change}%
          </span>
          <span className="text-muted-foreground">{changeLabel}</span>
        </div>
      </CardContent>
    </Card>
  );
};

export { StatsCard1 };
```

