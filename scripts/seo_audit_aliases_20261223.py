import pathlib
p=pathlib.Path(__file__).resolve().parent.parent/'_redirects'
s=p.read_text()
add=["/iso-20022-training /iso-20022-training-course 301","/iso-20022-training.html /iso-20022-training-course 301","/payments-ba-course /payments-business-analyst-training 301","/payments-domain-course /payments-domain-training 301"]
new=[a for a in add if a not in s]
if new: p.write_text("\n".join(new)+"\n"+s)
print("added",new)
