export async function selectNamedOption(page,name,value){
 const select=page.locator(`select[aria-label=${JSON.stringify(name)}]`);
 const caption=await select.locator(`option[value=${JSON.stringify(value)}]`).textContent();
 await page.getByRole('combobox',{name,exact:true}).click();
 await page.getByRole('searchbox',{name:/搜索选项|Search options/,exact:true}).fill(caption.trim());
 await page.locator('.searchable-select-popup').getByRole('option',{name:caption.trim(),exact:true}).click();
}
