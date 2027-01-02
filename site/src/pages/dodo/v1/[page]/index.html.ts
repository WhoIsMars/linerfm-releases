import terms from "../../../../policies/dodo/v1/terms/index.html?raw";
import privacy from "../../../../policies/dodo/v1/privacy/index.html?raw";
import refunds from "../../../../policies/dodo/v1/refunds/index.html?raw";

const documents = {terms,privacy,refunds};
export function getStaticPaths() {
  return Object.entries(documents).map(([page,document])=>({
    params:{page},props:{document}
  }));
}
export function GET({props}:{props:{document:string}}) {
  return new Response(props.document,{headers:{"Content-Type":"text/html; charset=utf-8"}});
}
