import ContainerFormLayout from "@/components/container-form-layout";
import InputError from "@/components/input-error";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemDescription, ItemHeader, ItemTitle } from "@/components/ui/item";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import SelectCommand from "@/components/ui/select-command";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import AppLayout from "@/layouts/app-layout";
import { ProductionOrder, ProductionOrderMaterial, Stock } from "@/types/resources";
import { Head, Link, router, useForm } from "@inertiajs/react";
import { ArrowLeftIcon, PlusIcon, TrashIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

let breadcrumbs = [
    {
        title: 'Production',
        href: route('production.index'),
    },
    {
        title: 'Production Order Detail',
        href: '',
    },
    {
        title: 'Issue Material',
        href: '',
    },
];

export default function Create({production, stocks, material, suggestedBatch}: {production: ProductionOrder, stocks: Stock[], material: ProductionOrderMaterial, suggestedBatch: Stock | undefined}) {
    breadcrumbs[1].href = route('production.show', production.id);
    const {data, setData, post, processing, errors } = useForm({
        request_uuid: crypto.randomUUID(),
        picks: [] as {stock_id: number, quantity: string}[],
        note: '',
    })
    const pickErrors = errors as Record<string, string | undefined>;

    console.log(material)
    const [stockOpen, setStockOpen] = useState(false);
    const [pickedStocks, setPickedStocks] = useState<Record<number, Stock>>({});
    const selectBatch = (stock: Stock) => {
        const quantity = Math.min(Number(stock.quantity), material.quantity_required - Number(pickedStocks[stock.id]?.quantity));
        setPickedStocks(previous => ({ ...previous, [stock.id]: stock }))
        setData((previous) => (
            previous.picks.some((pick) => pick.stock_id === stock.id)
                ? previous
                : { ...previous, picks: [...previous.picks, { stock_id: stock.id, quantity: String(quantity) }] }
        ))
    }

    const updatePickQuantity = (index: number, quantity: string) => {
        setData((previous) => ({
            ...previous,
            picks: previous.picks.map((pick, i) => (i === index ? { ...pick, quantity } : pick))
        }))
    }

    const removePick = (index: number) => {
        setData((previous) => ({ ...previous, picks: previous.picks.filter((_, i) => i !== index) }))
    }

    console.log("pickedStocks", pickedStocks, "data.picks", data.picks);
    const handleSuggestedBatch = () => {
        setStockOpen(false);
        router.reload({
            only: ['suggestedBatch'],
            onSuccess: (page) => {
                const remaining = Number(material.quantity_required) - Number(material.quantity_issued);
                const suggested = page.props.suggestedBatch as Stock[] | null;
                if (suggested?.length) {
                    allocateFEFO(remaining, suggested);
                } else {
                    toast.error('No suggested batch found');
                }
            },
        });
    }

    const allocateFEFO = (remaining: number, issueableStocks: Stock[]) => {
        const picks: { stock_id: number, quantity: string }[] = [];
        const selectedStocks: Record<number, Stock> = {};

        for (const stock of issueableStocks) {
            const quantity = Math.min(Number(stock.quantity), remaining);
            if (quantity > 0) {
                picks.push({ stock_id: stock.id, quantity: quantity.toString() });
                selectedStocks[stock.id] = stock;
                remaining -= quantity;
            }
            if (remaining <= 0) break;
        }

        setPickedStocks(selectedStocks);
        setData((previous) => ({ ...previous, picks }));
    }


    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        post(route('production.issue.store', {production: production.id, material: material.id}), {
            preserveScroll: true,
            onError: (formErrors) => {
                const issueErrors = formErrors as Record<string, string | undefined>;
                toast.error(issueErrors.status ?? issueErrors.picks ?? issueErrors.note ?? 'Failed to issue material');
            },
        });
    }

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Issue Material" />
            <ContainerFormLayout>
                <div className="mb-6 flex flex-col items-center justify-between">
                    <div className="flex items-center w-full">
                        <Button variant={'link'} className="p-0" asChild>
                            <Link href={route('production.show', production.id)}>
                                <ArrowLeftIcon className="mr-2" />
                                Back to index
                            </Link>
                        </Button>
                    </div>
                    <div className="w-full">
                        <h1 className="text2xl mb-4 font-bold">Issue Material</h1>
                        <p className="text-muted-foreground mb-6 text-sm">({material.product?.sku}) {material.product?.name} - {production.order_number}</p>
                    </div>
                </div>
                <form className="grid grid-cols-2 gap-4" onSubmit={handleSubmit}>
                    <div className="flex flex-col gap-1.5 col-span-2">
                        <Label>Picks</Label>
                        {data.picks.map((pick, index) => {
                            const stock = pickedStocks[pick.stock_id]
                            return (
                                <Item className="border" key={pick.stock_id}>
                                    <ItemHeader>
                                        <ItemTitle>Batch: {stock?.batch?.batch_number}</ItemTitle>
                                        <ItemTitle>In Stock: {Number(stock?.quantity)}</ItemTitle>
                                    </ItemHeader>
                                    <ItemContent>
                                        <Input
                                            type="number"
                                            value={pick.quantity}
                                            onChange={(e) => updatePickQuantity(index, e.target.value)}
                                            max={Number(stock?.quantity)}
                                        />
                                        <InputError message={pickErrors[`picks.${index}.quantity`] ?? (Number(pick.quantity) > Number(stock?.quantity) ? `Quantity exceed available stock (${Number(stock?.quantity)}).` : undefined)} />
                                    </ItemContent>
                                    <ItemActions>
                                        <Button variant="destructive" size={"icon"} type="button" onClick={() => removePick(index)}>
                                            <TrashIcon className="h-4 w-4" />
                                        </Button>
                                    </ItemActions>
                                </Item>
                            )
                        })}

                        <Popover open={stockOpen} onOpenChange={setStockOpen}>
                            <PopoverTrigger asChild>
                                <Button variant="link" type="button"><PlusIcon/>Add Stock</Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-full"  align="center">
                               <SelectCommand
                                    lists={stocks}
                                    onSelect={(item) => {selectBatch(item); setStockOpen(false)}}
                                    placeholder="Select a batch"
                                    emptyText="No batches found."
                                    renderItem={(item) => <Item key={item.id} className="w-full">
                                        <ItemContent>
                                            <div>
                                                <ItemTitle>{item.batch?.batch_number}</ItemTitle>
                                                <span>{item.product?.name}</span>
                                                <ItemDescription>{`${item.location?.name}`}</ItemDescription>
                                            </div>
                                            <div>
                                                <span>{Number(item.quantity)} {item.unit}</span>
                                            </div>
                                        </ItemContent>
                                    </Item>}
                                />
                            </PopoverContent>
                        </Popover>
                        <Button variant={'default'} type="button" onClick={handleSuggestedBatch}>Auto-Select Batch</Button>
                        {pickErrors['picks.0.stock_id'] && <p className="text-sm text-red-500">{pickErrors['picks.0.stock_id']}</p>}
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label className="text-right justify-end">Required Quantity</Label>
                        <Input
                            type="number"
                            className="text-right"
                            value={Number(material.quantity_required) - Number(material.quantity_issued)}
                            readOnly
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label>Total Pick Quantity</Label>
                        <Input
                            type="number"
                            value={data.picks.reduce((acc, pick) => acc + Number(pick.quantity), 0)}
                            readOnly
                        />
                        {pickErrors['picks.0.quantity'] && <p className="text-sm text-red-500">{pickErrors['picks.0.quantity']}</p>}
                        {pickErrors.picks && <p className="text-sm text-red-500">{pickErrors.picks}</p>}
                    </div>
                    <div className="flex flex-col gap-1.5 col-span-2">
                        <Label>Notes</Label>
                        <Textarea className={errors.note ? 'border-red-500' : ''} value={data.note} onChange={(e) => setData('note', e.target.value)} />
                        {errors.note && <p className="text-sm text-red-500">{errors.note}</p>}
                    </div>
                    <div>
                        <Button variant={'secondary'} type="submit" disabled={processing || data.picks.length === 0}>Submit</Button>
                    </div>
                </form>
            </ContainerFormLayout>
        </AppLayout>
    )
}
