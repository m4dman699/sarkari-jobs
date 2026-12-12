# Feature 1

Split feature section with a large heading, optional description, an outline call-to-action, and a square bordered product image in the second column.

- ID: feature1
- Type: block
- Access: free
- Groups: feature
- URL: https://www.shadcnblocks.com/block/feature1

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
npx shadcn@latest add @shadcnblocks/feature1
```

Pro, Premium, and Elite items need a `SHADCNBLOCKS_API_KEY` and an Authorization header on the registry. See https://www.shadcnblocks.com/docs/shadcn-cli/overview

## Install with an LLM (MCP)

1. Initialize the shadcn MCP server in your editor:
   `pnpm dlx shadcn@latest mcp init --client cursor`
2. Keep the `@shadcnblocks` registry in `components.json` (same as above).
3. Ask your assistant to install this item, for example:
   - Install the feature1 block from shadcnblocks using the shadcn CLI
   - Add @shadcnblocks/feature1

MCP docs: https://www.shadcnblocks.com/docs/shadcn-mcp/overview

## Task

Add this block to the current project.

Prefer the shadcn CLI above. Set `"style": "radix-vega"` in components.json to get the Radix UI version shown below; the CLI installs the matching shadcn/ui dependencies (button) automatically.

If the CLI is unavailable, create `components/feature1.tsx` with the source below (written for Radix UI), add any shadcn/ui components it imports with `npx shadcn@latest add <name>`, and keep the `@/` import aliases from components.json.

Then render `<Feature1 />` where it belongs and replace placeholder content with real data. Do not change the visual design unless asked.

## Source (Radix UI)

```tsx
import { cn } from "cn";
import { Button } from "@/components/ui/button";

interface Image {
  src: string;
  alt: string;
  srcDark?: string;
}
interface Button {
  text: string;
  url: string;
  icon?: React.ReactNode;
}
interface Buttons {
  primary?: Button;
  secondary?: Button;
}

interface FeatureSingleFocusProps {
  heading: string;
  description: string;
  image: Image;
  buttons?: Buttons;
  className?: string;
}

type Props = Partial<FeatureSingleFocusProps>;

const defaultProps: FeatureSingleFocusProps = {
  heading: "Ship the roadmap your team actually believes in.",
  description:
    "Shadcnblocks gives product and design teams a single place to plan, review, and launch. Connect strategy to execution with blocks that stay on-brand and ready to ship.",
  buttons: {
    secondary: {
      text: "Learn more",
      url: "#",
    },
  },
  image: {
    src: "https://cdn.shadcnblocks.com/shadcnblocks/image-set/modern/saas-details/saas-detail-1-1x1.png",
    alt: "Product interface",
  },
};

const Feature1 = (props: Props) => {
  const { heading, description, image, buttons, className } = {
    ...defaultProps,
    ...props,
  };

  return (
    <section className={cn("py-32", className)}>
      <div className="container">
        <div className="grid items-center gap-16 lg:grid-cols-2">
          <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
            <h2 className="mb-6 text-4xl font-semibold tracking-tight text-balance lg:text-5xl">
              {heading}
            </h2>
            {description && (
              <p className="mb-8 max-w-xl text-muted-foreground lg:text-lg">
                {description}
              </p>
            )}
            <div className="flex w-full flex-col justify-center gap-2 sm:flex-row lg:justify-start">
              {buttons?.secondary ? (
                <Button variant="outline" asChild>
                  <a
                    href={buttons.secondary.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {buttons.secondary.text}
                  </a>
                </Button>
              ) : null}
            </div>
          </div>
          <img
            src={image.src}
            alt={image.alt}
            className="aspect-square w-full rounded-lg border border-border object-cover"
          />
        </div>
      </div>
    </section>
  );
};

export { Feature1 };
```

