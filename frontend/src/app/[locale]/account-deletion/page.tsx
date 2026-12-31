import { notFound } from "next/navigation";
import { AccountErasurePage } from "@/components/account-erasure-page";
export const metadata={title:"Account deletion | AGD LAW AI"};
export default async function Page({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;if(locale!=="ar"&&locale!=="en")notFound();
 return <AccountErasurePage locale={locale}/>;
}
