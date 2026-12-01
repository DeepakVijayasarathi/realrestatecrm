"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { api, resolveMediaUrl } from "@/lib/api";
import { Badge, Button, Card, Spinner } from "@/components/ui";
import { BuildingIcon, CameraIcon, CheckIcon, CopyIcon, MapPinIcon, SendIcon, VideoIcon, XIcon } from "@/components/icons";
import { fmtMoney, labelize } from "@/lib/types";
import { youtubeEmbedUrl } from "@/lib/youtube";

interface PublicProperty { id:string; title:string; type:string; category:string; location:string; address?:string|null; areaSqft?:number|null; bedrooms?:number|null; bathrooms?:number|null; furnishing?:string|null; amenities:string[]; price:number|string; currency:string; description?:string|null; videoUrl?:string|null; youtubeUrl?:string|null; latitude?:number|null; longitude?:number|null; status:string; images:{id:string;url:string;isPrimary:boolean;sortOrder:number}[] }

export default function SharedPropertyPage() {
  const { id } = useParams<{id:string}>();
  const [property,setProperty] = useState<PublicProperty|null>(null);
  const [branding,setBranding] = useState({appName:"Thanjai Property",tagline:"Real Estate · Since 2009",logoUrl:null as string|null});
  const [error,setError] = useState<string|null>(null);
  const [activeImage,setActiveImage] = useState(0);
  const [lightbox,setLightbox] = useState(false);
  const [copied,setCopied] = useState(false);
  useEffect(()=>{Promise.all([api.get<{data:PublicProperty}>(`/properties/public/${id}`),api.get<{data:Partial<typeof branding>}>('/settings/branding/public')]).then(([p,b])=>{setProperty(p.data);setBranding(x=>({...x,...b.data}))}).catch(e=>setError(e.message))},[id]);
  const embed = useMemo(()=>youtubeEmbedUrl(property?.youtubeUrl || ""),[property?.youtubeUrl]);
  if(error)return <main className="flex min-h-screen items-center justify-center bg-slate-100 p-6"><Card className="max-w-md p-8 text-center"><BuildingIcon className="mx-auto h-12 w-12 text-slate-300"/><h1 className="mt-3 text-lg font-semibold">Property unavailable</h1><p className="mt-1 text-sm text-slate-500">This listing may have been removed or made private.</p></Card></main>;
  if(!property)return <div className="min-h-screen bg-slate-100"><Spinner/></div>;
  const images=property.images;
  const image=(index:number)=>resolveMediaUrl(images[index]?.url||"");
  async function share(){const data={title:property!.title,text:`${property!.title} · ${fmtMoney(property!.price,property!.currency)} · ${property!.location}`,url:window.location.href};if(navigator.share)await navigator.share(data).catch(()=>{});else await copyLink()}
  async function copyLink(){await navigator.clipboard.writeText(window.location.href);setCopied(true);setTimeout(()=>setCopied(false),1800)}
  function move(delta:number){setActiveImage(i=>(i+delta+images.length)%images.length)}
  const facts=[
    {label:"Property type",value:labelize(property.type)},
    {label:"Category",value:labelize(property.category)},
    {label:"Bedrooms",value:property.bedrooms??"Not specified"},
    {label:"Bathrooms",value:property.bathrooms??"Not specified"},
    {label:"Built-up area",value:property.areaSqft?`${property.areaSqft.toLocaleString('en-IN')} sq ft`:"Not specified"},
    {label:"Furnishing",value:property.furnishing?labelize(property.furnishing):"Not specified"},
  ];
  return <main className="min-h-screen bg-[#f6f7f9] pb-24 text-slate-900 lg:pb-10">
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-xl print:static">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        {branding.logoUrl?<img src={resolveMediaUrl(branding.logoUrl)} alt={branding.appName} className="h-11 max-w-52 object-contain"/>:<div><div className="font-semibold">{branding.appName}</div><div className="text-[10px] uppercase tracking-[.18em] text-brand-600">{branding.tagline}</div></div>}
        <div className="flex gap-2 print:hidden"><Button size="sm" variant="secondary" onClick={copyLink}><CopyIcon className="h-4 w-4"/>{copied?"Copied":"Copy link"}</Button><Button size="sm" onClick={share}><SendIcon className="h-4 w-4"/>Share</Button></div>
      </div>
    </header>
    <nav className="sticky top-[69px] z-20 hidden border-b border-slate-200/80 bg-white/90 backdrop-blur-xl lg:block print:hidden">
      <div className="mx-auto flex max-w-7xl gap-7 px-6 text-sm font-medium text-slate-500"><a className="border-b-2 border-brand-600 py-3 text-brand-700" href="#overview">Overview</a><a className="py-3 hover:text-slate-900" href="#details">Details</a>{property.amenities.length>0&&<a className="py-3 hover:text-slate-900" href="#amenities">Amenities</a>}{(embed||property.videoUrl)&&<a className="py-3 hover:text-slate-900" href="#video">Video tour</a>}{property.latitude!=null&&<a className="py-3 hover:text-slate-900" href="#location">Location</a>}</div>
    </nav>

    <div id="overview" className="mx-auto max-w-7xl space-y-7 px-4 py-5 sm:px-6 lg:py-8">
      <section className="relative flex flex-col justify-between gap-4 overflow-hidden rounded-3xl border border-white bg-gradient-to-br from-white via-white to-brand-50/70 p-5 shadow-sm lg:flex-row lg:items-end lg:p-8">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-brand-200/25 blur-3xl"/>
        <div><div className="mb-3 flex flex-wrap gap-2"><Badge value={property.status}/><span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-200">{labelize(property.category)}</span></div><h1 className="max-w-4xl text-3xl font-bold tracking-tight sm:text-4xl">{property.title}</h1><p className="mt-2 flex items-center gap-1.5 text-slate-500"><MapPinIcon className="h-4 w-4"/>{property.location}{property.address?` · ${property.address}`:""}</p></div>
        <div className="lg:text-right"><div className="text-xs font-semibold uppercase tracking-widest text-slate-400">Property price</div><div className="mt-1 text-3xl font-bold text-brand-700 sm:text-4xl">{fmtMoney(property.price,property.currency)}</div></div>
      </section>

      <section className="overflow-hidden rounded-3xl bg-slate-900 shadow-xl shadow-slate-900/10 ring-1 ring-slate-900/10 print:shadow-none">
        {images.length?<><div className="relative lg:hidden"><button className="group relative block h-[340px] w-full overflow-hidden sm:h-[480px]" onClick={()=>setLightbox(true)}><img src={image(activeImage)} alt={`${property.title} photo ${activeImage+1}`} className="h-full w-full object-cover"/><div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-black/10"/><span className="absolute bottom-4 right-4 flex items-center gap-2 rounded-full bg-black/65 px-4 py-2 text-sm font-medium text-white backdrop-blur"><CameraIcon className="h-4 w-4"/>All {images.length} photos</span></button>{images.length>1&&<><button aria-label="Previous photo" onClick={()=>move(-1)} className="absolute left-3 top-1/2 h-11 w-11 -translate-y-1/2 rounded-full bg-white/90 text-xl shadow">‹</button><button aria-label="Next photo" onClick={()=>move(1)} className="absolute right-3 top-1/2 h-11 w-11 -translate-y-1/2 rounded-full bg-white/90 text-xl shadow">›</button></>}</div><div className="relative hidden h-[580px] grid-cols-4 grid-rows-2 gap-1 lg:grid"><button onClick={()=>{setActiveImage(0);setLightbox(true)}} className="group col-span-2 row-span-2 overflow-hidden"><img src={image(0)} alt={`${property.title} main view`} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"/></button>{[1,2,3,4].map((i)=>images[i]?<button key={images[i].id} onClick={()=>{setActiveImage(i);setLightbox(true)}} className="group overflow-hidden"><img src={image(i)} alt={`${property.title} view ${i+1}`} className="h-full w-full object-cover transition duration-500 group-hover:scale-105"/></button>:<div key={i} className="bg-slate-800"/>)}<button onClick={()=>setLightbox(true)} className="absolute bottom-5 right-5 flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-xl hover:bg-slate-50"><CameraIcon className="h-4 w-4"/>Show all {images.length} photos</button></div><div className="flex gap-2 overflow-x-auto bg-slate-950 p-3 lg:hidden">{images.map((x,i)=><button key={x.id} onClick={()=>setActiveImage(i)} className={`h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 ${i===activeImage?'border-brand-500':'border-transparent opacity-65'}`}><img src={resolveMediaUrl(x.url)} alt="" className="h-full w-full object-cover"/></button>)}</div></>:<div className="flex h-96 flex-col items-center justify-center text-slate-500"><BuildingIcon className="h-16 w-16"/><p className="mt-3 text-sm">Photos will be added soon</p></div>}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card id="details" className="scroll-mt-32 p-5 sm:p-7"><h2 className="text-xl font-semibold">Property highlights</h2><div className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-slate-200 sm:grid-cols-3">{facts.map(f=><div key={f.label} className="bg-gradient-to-br from-white to-slate-50 p-4"><div className="text-xs font-medium uppercase tracking-wide text-slate-400">{f.label}</div><div className="mt-1.5 font-semibold text-slate-800">{f.value}</div></div>)}</div></Card>
          {property.description&&<Card className="p-5 sm:p-7"><h2 className="text-xl font-semibold">About this property</h2><div className="mt-4 h-1 w-12 rounded-full bg-brand-500"/><p className="mt-4 whitespace-pre-wrap text-[15px] leading-7 text-slate-600">{property.description}</p></Card>}
          {property.amenities.length>0&&<Card id="amenities" className="scroll-mt-32 p-5 sm:p-7"><h2 className="text-xl font-semibold">Amenities and features</h2><div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">{property.amenities.map(x=><div key={x} className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-white px-3 py-3 text-sm font-medium text-emerald-800"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100"><CheckIcon className="h-3.5 w-3.5"/></span>{x}</div>)}</div></Card>}
          {(embed||property.videoUrl)&&<Card id="video" className="scroll-mt-32 overflow-hidden"><div className="flex items-center gap-2 border-b p-5 text-xl font-semibold"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50"><VideoIcon className="h-5 w-5 text-brand-600"/></span>Video tour</div>{embed&&<div className="aspect-video"><iframe className="h-full w-full" src={embed} title={`${property.title} video tour`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen/></div>}{property.videoUrl&&<div className="bg-black"><video className="max-h-[650px] w-full" controls preload="metadata" playsInline src={resolveMediaUrl(property.videoUrl)}>Your browser does not support video playback.</video></div>}</Card>}
          {property.latitude!=null&&property.longitude!=null&&<Card id="location" className="scroll-mt-32 overflow-hidden"><div className="flex items-center justify-between gap-3 p-5"><div><h2 className="text-xl font-semibold">Location</h2><p className="mt-1 text-sm text-slate-500">{property.address||property.location}</p></div><a target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${property.latitude},${property.longitude}`}><Button variant="secondary"><MapPinIcon className="h-4 w-4"/>Open Maps</Button></a></div><iframe title="Property location" className="h-80 w-full border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade" src={`https://www.google.com/maps?q=${property.latitude},${property.longitude}&z=15&output=embed`}/></Card>}
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start"><Card className="overflow-hidden border-brand-100"><div className="bg-gradient-to-br from-brand-600 to-brand-800 p-6 text-white"><div className="text-sm text-white/75">Interested in this property?</div><div className="mt-1 text-xl font-semibold">Arrange a site visit</div><p className="mt-2 text-sm leading-6 text-white/80">Share this listing with the agency and request the latest availability, price and viewing time.</p></div><div className="space-y-3 p-5"><Button className="w-full" onClick={share}><SendIcon className="h-4 w-4"/>Share property</Button><Button className="w-full" variant="secondary" onClick={()=>window.print()}>Download / print brochure</Button><Button className="w-full" variant="ghost" onClick={copyLink}><CopyIcon className="h-4 w-4"/>{copied?"Link copied":"Copy property link"}</Button></div></Card><Card className="p-5 text-xs leading-5 text-slate-500"><strong className="block text-sm text-slate-700">Important information</strong><p className="mt-2">Price, dimensions and availability are subject to confirmation. Verify legal documents, approvals and measurements before making a financial commitment.</p></Card></aside>
      </div>
    </div>

    <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t bg-white/95 p-3 shadow-2xl backdrop-blur lg:hidden print:hidden"><Button className="flex-1" variant="secondary" onClick={copyLink}><CopyIcon className="h-4 w-4"/>{copied?"Copied":"Copy"}</Button><Button className="flex-[2]" onClick={share}><SendIcon className="h-4 w-4"/>Share this property</Button></div>
    {lightbox&&images.length>0&&<div className="fixed inset-0 z-50 flex flex-col bg-black/95 p-3 text-white" role="dialog" aria-modal="true"><div className="flex items-center justify-between p-2"><span className="text-sm">{activeImage+1} / {images.length}</span><button aria-label="Close gallery" className="rounded-full bg-white/10 p-2 hover:bg-white/20" onClick={()=>setLightbox(false)}><XIcon className="h-6 w-6"/></button></div><div className="relative flex min-h-0 flex-1 items-center justify-center"><img src={image(activeImage)} alt={`${property.title} photo ${activeImage+1}`} className="max-h-full max-w-full object-contain"/>{images.length>1&&<><button aria-label="Previous photo" onClick={()=>move(-1)} className="absolute left-1 rounded-full bg-white/10 px-4 py-3 text-3xl hover:bg-white/20 sm:left-6">‹</button><button aria-label="Next photo" onClick={()=>move(1)} className="absolute right-1 rounded-full bg-white/10 px-4 py-3 text-3xl hover:bg-white/20 sm:right-6">›</button></>}</div><div className="flex justify-center gap-2 overflow-x-auto p-3">{images.map((x,i)=><button key={x.id} onClick={()=>setActiveImage(i)} className={`h-14 w-20 shrink-0 overflow-hidden rounded border-2 ${i===activeImage?'border-brand-500':'border-transparent opacity-60'}`}><img src={resolveMediaUrl(x.url)} alt="" className="h-full w-full object-cover"/></button>)}</div></div>}
  </main>;
}
