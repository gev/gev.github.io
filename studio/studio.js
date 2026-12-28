"use strict";
document.documentElement.classList.add("enhanced");
const drawer = document.querySelector("#tree");
const toggle = document.querySelector("#menu");
function openTree(open) {
    drawer.classList.toggle("visible",open);
    toggle.setAttribute("aria-expanded",String(open));
    toggle.textContent=open ? "Закрыть" : "Разделы";
}
toggle.addEventListener("click",()=>openTree(!drawer.classList.contains("visible")));
document.addEventListener("keydown",event=>{
    if(event.key==="Escape" && drawer.classList.contains("visible")){
        openTree(false);
        toggle.focus();
    }
});
document.addEventListener("click",event=>{
    if (!drawer.contains(event.target) && !toggle.contains(event.target)) openTree(false);
});
const selected=drawer.querySelector("[aria-current=page]");
if(selected && selected.offsetTop>innerHeight-130)selected.scrollIntoView({block:"nearest"});
document.querySelectorAll(".copy").forEach(button=>{
    button.addEventListener("click",async()=>{
        const code=button.closest(".snippet").querySelector("code");
        try{
            await navigator.clipboard.writeText(code.textContent);
            button.textContent="Скопировано";
        }catch{
            const range=document.createRange();
            range.selectNodeContents(code);
            const selection=getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
            button.textContent="Код выделен";
        }
        setTimeout(()=>{button.textContent="Копировать"},1700);
    });
});
const scheme=document.querySelector(".scheme");
if(scheme){
    const options=scheme.querySelectorAll("[data-group]");
    const captions=scheme.querySelectorAll("[data-caption]");
    options.forEach(button=>button.addEventListener("click",()=>{
        const mode=button.dataset.group;
        scheme.dataset.focus=mode;
        for(const item of options)item.setAttribute("aria-pressed",String(item===button));
        for(const label of captions)label.hidden=label.dataset.caption!==mode;
    }));
}
