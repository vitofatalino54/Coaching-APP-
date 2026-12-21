import React, { useState, useEffect, useRef, useMemo } from "react";
import { CALENDARI, stagioneInCorso, serieDaId } from "./calendari";
import { t, tr, locale, linguaCorrente, impostaLingua, LINGUE as LINGUE_SITO } from "./i18n";
import { BASI, PEDALIERE, POSTAZIONI, ALTRO, tipoDi } from "./periferiche";
import { api, modoLive, salvaToken, haToken, suUscita } from "./api";
import { PaginaLegale, LinkLegali, DOCUMENTI, type ChiaveDoc } from "./legale";
import { trovaCurve, punti } from "../server/src/telemetria/analisi";
import { adattaCoach, adattaSessione, adattaDisponibilita, regoleVersoServer, slotVersoIso, isoLocale } from "./live";

/* ==================================================================
   CORDA — baseline sito v3
   Piattaforma di coaching per iRacing.

   ---- COME CARICARE I TUOI MEDIA ----
   Metti l'URL del file dentro MEDIA qui sotto, accanto al codice dello
   slot. Il placeholder sparisce da solo e al suo posto compare il tuo
   video (in loop, muto) o la tua immagine. Non serve toccare altro.

   Esempio:  V01: "https://.../onboard-monza.mp4",
   ================================================================== */

const MEDIA = {
  V02: "media/v02.mp4", // come funziona, passo 1 — ricerca coach (registrata dal sito, stagione 2027 S1)
  V03: null, // come funziona, passo 2 — sessione live vista dal coach
  V04: null, // come funziona, passo 3 — curva iRating che sale
  V05: "media/v05.mp4", // chiusura — montaggio gare, loop (720p, senza audio)
};

// badge "Funziona su iRacing": MODALITA_BADGE vive più sotto, subito sopra
// BadgeIRacing (deve venire dopo anyOf — vedi il commento lì). Qui resta
// solo l'asset che quella variabile sceglie se mostrare o no.
// PNG/WEBP fornito: silhouette bianca su trasparente, 640×490, senza
// wordmark. Incorporato come data URI — stesso file sorgente, un solo
// costante da sostituire, funziona identico nell'app Vite e nell'artifact
// HTML statico (nessun asset esterno da servire in nessuno dei due). Se in
// futuro arriva una versione SVG basta cambiare questo valore (anche con
// un "data:image/svg+xml,..."): BadgeIRacing non va toccato, il tag <img>
// e il suo CSS restano gli stessi per qualunque formato raster o vettoriale.
const LOGO_IRACING_DATAURI = "data:image/webp;base64,UklGRtgeAABXRUJQVlA4TMseAAAvf0J6EP8nFkzmLx1C7/zP/wQkdJznKGjbRkr4095/ByAiJgDp64ATzjIiQAfskwoZ3zTs8IRZWW/Yth2SpG3bHpGZ5WoV2rZtc2zbtm1X27ZtjG1P23Z32Zlxxu9BxHHsMRci+j8B/rDtX+S0/7/Hc2YlGyfESQINFiS4O3VFW9zd6kqBGtCWFmlxqxsuBV5Yi7trKA1QQiAQ992szPPxR8Mmmedjnhzk9ZaI/k+AG7zd4QsAYBqy99KlY29XgaCOz5e7+zVt3GbJhtCgzoADvZNv3tr/6OIvAzr+W3t2dLzRJ+PzhOsBnZiT1To43hh0Z5LtaEAn7mR4B8e9kl0hPn8GdIL3PNrSPu331BZR1wM67M3NDYrGdEhf/8GqgA74r/+tX7Ta/NvT1YM6EPjZ/o3r9iyrDYEdMMW1aVfbCpV47v+fmjRPJUpNd+ZP/5e27603K0+u1dtDff7sgQWIiBl1oPLkGL31xp/9iudf2rLKO5uw1KK6lXZulIYrLZV0FPd9cttU0qmC9//JVjmnuhcFXSvn1PMC1/pXyqnhjfOZSjks1QvcWaUyDvzAvSjsUylnqMsLPBhcGadOrjfFQyrj+Bz1Bo+FVsKBL7xyjqmM083hDV4KDuDE3vDK804AR93qFd5JC97A2x6v8L1w8KZTtndn2gZvQi55575nB27ghzL8khG8GeHyrqhr8OaJIu/ce4I3zXPKMCMSuIm/XoafMgM3gXvLUNwrgMB8LaSps8rgjo8LGpg7/HTu+NuRhMGznjIc6R4wsIxNRUT37gTC4pLLYNakBApM43Kx1J/96bKtKYNbeEOQgHXLwtILmtEFb5fF/a5KgOCRq3j/0YQ9ppUl+qwVGFA2cy8+IqxRXlncIy2CAsogDb18gyolKrF3bpnMMjsgUOMaeslfIInFjNv2181srUxu9GorEGCdz725W4civwEXnFjO2+oFArpko7cb/QmKXOjA8p+UGAAI3oLeuvsDPdV/51iBRVfb9GN9nF4dD6cnZjtW7PYG9Avaid66BzNyqm7hFeTOS2Hfi8Ve7bABNX7fubGii+4ln8929Lo9UKN+VIIVv7ct957I8SrDTM7gPNShWVOReeZfuTf8VyCGNbyHuix5wiZei3T01j2Mmoj9qNNjnXmnzOdeZcUTY5vP9WK+SKDdI2no9R9mWtgAO+r3EZt1Uz1e8beBloYpqOPsTqTzzUCvs1vS4vcL6npTZcqx8ej9cX9ans/TV/kjIcaFnPWOzwJS2CrU+f42hGODPd4VPEuL73m9uTNT+BZ6EL2/GkWL5bju8q6gGxvoKsMaRgvM0vTmfp3GtrAD6L1rLBDTOl13ZQ+RTRnpLkNWS2qsv+rO3VWbay1vYRlPhlIDz7l1FxuTzLSqe7CsK83kRJ3XnVu2rBbP1BmuMo0Hckxf6c91f+wXYtmTmVhWdxt64AWPAO6hO5M4FnYEy5waT1DNOyK4RcOqU+wTd9mOhRIUdEQIN7aptcWv+gVY9o1+BJl+EcN19/Sjl88GLMezE7tUVRkx8Jko7v6W7HrRVR6IWuGByfEKLWOFMb9mcCvsGJa7lrOoNqPkOWFcd0lFZrFx7vJD1K48qxLSqsSrfKeuosOTiBV9Giv25lOExGV79d0JXblFD0dopYz3VBAei6TD76w3jkc/1pd75nKbVW3+wop2TqRDnefNnpAWBfpy9/YkVfwxXmG420wGNPXczz2IBe3Smft9XUoFbNCw4m/E0gHzPPfZHAAwQW9mTUVCqZ95UIc5zQjxW1xSyuUEAKidqjM3OiLCpx6FqMe8NoSA35DjbnQfbsgAwPKj3tzCu+kUcQP10Y4SYJFPjnwyFEp9zqU3N+eJilyyLkd9er4PoMT7Khd155YuamETiXUr0gk655qJUj7Sn2u2XJrAo8ijqFv3iHE0QW2X/lw39510Fqmva/rB/a8RBXtEcGMftLI4FJ+MOj70EVVDXSIgpg1UHgap01FX06mKvCUGuuaGPgSqnSwFynJB0PNHM/bQ5223FMCTeYIgT+6uPOQJPoVy4DPfJQjixToPeZ7NlwQI36aJ4llgebgzn8sC1D8pCub2Zg9zgs6iNLCWf4mCl+If5jTP0tsUwgAaXxQF11gf4gx06+1V0liNNW5BnOMf4nyIMgHg2/vnvduW/nQwV2+Y+eefO5cPDnsg8anWqHOvYRPf/6jUtyYM7vlo05pVTQ8QiyUDwBrkr1hCGi/J11mpjsNd2QOFObR5v483nkq+l2t3o5cue15GyuVja75bOXvaxL6dE6pamNz575eO+1qHpguA/Ea7BwYW0nTsz+fSHVjBHkde6vnfZw1oEmGRtzdKdPeWUYD6erEAyC+FPxCwKm2mHczWUL+enNPfD2sYzKSsdjbq7hPDgIBdIiB+Y5M/S53X9xWggFl7P24frEqX72rU33TjgD52IUp6y565/co0jqIWn5je1MTkqo9TaiLPCoEXY6XO+vweJ4rtOjg+iklUQjJKjTpPDP65Rd78eh9wofjavSUdrFJkNbO6B1FuoJsYmNlB1pROm4uQRp67pae/9MTOP3Jg+UUuwgFDeUoQ3BYmZ3Ff3ONIZ+HBASFMamoeQ1HLR08zkndEKZkdzuTL2vuUG2m17+9bRWLYO1yU8jHm9w3E/K0o6Nr/nEWyWI2vipBe+7ZnfaUlaC8KGltaCYzEd6swiPkz/KXKp8dZjiQX/tjUJClPFQtiPq0NY9kuEPJVkfLEIr8qQrLvTQ9kMhK4GQXd0hzeYv1NJMQjCbKkPH2RI+UXnjFJyLNOQfZ1h8fAYI9Q+PeTqhSFf1WIxNuXVZcO668o5vHBludUWSsW3n07QH7ULqc8SL52tqdJHoK6zf5twavXxMi9LgzPgVr7xULHf5pLDov6NBMNMestJglKuz+KEdGtCVH6WBw8iNU9JBbykzWkxvbsITca5NVYOVCeuobiOsOS4EUAda5yoVDbEykvLP7rbDRM1wg5aP0XiuusT4FHQcd0sRB31WaSEjTyMkcD3W2RgdA/UeDf68Oz2ExNMDzbXpERpdleFxpqfqIEsMkugbLPg3dBzFXRMHucVT5Mg3PQYLWpElAnBcV1zlCMDN51i4bOH6JkwzypGA33HDM8NpuLY5/lA4YWd0U49BxoIhfKgBw0Xq2m4cXeQmFTxviCsbG3nMIhv9xJKjrfRCN+mRnda25R8r5vooLBQcxR8RBvNGDyEHOIG9JGi8GpZ1BInrOpix+U1YtYr3wC8ECcNFjmu9GQb4UZXGNNBJ656kkblN2LwPpWIQF8bxNFEnrkozE7OxqbOh31z3O+7WSG8vQksIwvEg/x6uOKFISeRaN+3chY4KCb+nNt6WSG8vUmUIe6CMDMEYoMzPQY1s8mw2IRbyRpqPv0gRYob48CNrqYACz8wMf4EorRsE9UMaqID9I01L32Z10GkgHmT10EoH1+kNFZf0Pjvh1vUIlH3ah/bUsMVKBnQfB6jQB0rgoxuGftBlbSxpiC/uQoYGpDkBFIuEAB8o3VmZGF7EYj72NI4as8KOK9JnICvbIoQL67HjMuNshpaG8bkd9CDYUseFZSLJ94KEA80UIxrMjjaOhfMeNRR9hRzOJekgIRe2nApK7MoNh4zdh+thpPy1soaFF3WYHWGTRgWg9mTHEX0Ni3+htOvZMoanZ7aVFe9dCAuRPNhjTVbXB7g43Fp81b11DY5GhpgcDficDCmRYDqpWMBn8y1EhY4x35HhR3gyIvUDeLCHQtDTEcZYbb6M5FGAh77DqK7BgIEgOvOIhAzwyz0dT7B43+rxgDSbyMQh+Nkhq/DZwITG9rMMoczfCuGkjwGhTaPoBJDTRIpgLXBxpLg3R8cFKGOYXiK/1BbmBYIRUlvZiRsG/5A1T8BRSZH44F2TEt0YjAIxFGkuhG478QaRTKQk2ok/EgPRC9nwr3ewZi24wSeCrUKHrnocDuLWEgQaxNChF4vb5xdHfIwJEQg2hyBQW+9U4QyBCoA/OJ0H7wMYrwQyiDe4MNIWhyMhdoR0MV5Aisw27RgIUjmTGYXndLwcUoI4jf5EaR99hAlkBpfVojAW93NYbEGyiFWQkGELeLo9AZreUJIG6VkwRM7WgyAJ+VWI68VIPR2tEX9AMK7pkoUxAwo5AEzPowzqwqjLYWd++juUrs6VdP7Nny83dfz549e/aC71dvO5KUbne6NUPAAeSpk1yi4VypAnV4OgnIs/9YvuC92gplc3gp2rF3n2gYEWAzK+C1yRYQ0+qld1cey3HT9x55zW6h8JP9FSidr5JQKi/Z+LiVrJhkRER+vJsPg/JniurXZMSi4zmctK9V4nzWc/GyfBawZifJQOQFG9qqRA13IGLJpxEMKpypAQn9vznvoOtXK3Ev5qPw5bf5LWAJe+lAxNS3A0gybULEzBFm0KspstPMI4Wcph2+lClxbY+g+Eda+i6A2MMaIWhfEU5RrVuI6YNU0LMa1nHWOTtFRwPoUhMXXsv2iGcWhH0Y1DrECUH3zyEEvVSCRa+ooHc1vM+6Oxo5Z0PJsg5M5kjhsd7wY1D/DCcEPYtUer5EvsoGIpoaz7jkJOZiJFXWCQVIYvSliD+DdjcpQc9LjBplJ+Z2BkFZ5KijTlL+rk4UG5OHJJrVafBp0CePErwRS43vOTwXJgoA2J7f5ybkejxRXdKRxh/rwbeZpngowTkmYvwv4d81BAIwP/kfu+REnUYaf24E/wah20lJrUuMeT+6FoSKBMz/+e0lMqPM8pBgfm5o+Tlol04Jn6zQAlM86Do5tXtTG8S/UEMIAAjue8hNQlI1khIzkMLY+gb468qJeSYnBI+GERO5KtteeHPtU1bomNRNFGARE5I9BFyIoMi8XKOgeEp1+DyI+5sSe1tiILDDS08n+AJA4OpWwgCw2l+nc+FOBNHDYj8tRgJPv5gK38e6OQjBgdR4aZ4aJxCA2mmbXbQ//MixvnAaCTQ7Lo/A/wGb5SZkEFmm8b5CAQSMuqaJtcaHmqoz85HA2PutLUgAAnZKkGUYiM6iZ+ULNV8lJn6nBwmMvlkBf3VpgbpX5cfWQzgApeaPBQK9A7S2uowEmt0XWBAD65MnPcFPEwBg7biuUJietLT4m1OwuZkFOYB5llt2YrqQAOD/xJoCMexNSIlJ4kjhVPwdJQaitstOg5ZEAAR0/eG2JsC1OEqC1iGJZXcIA1qlSE6XumQAWBt9cjaP621XECHqyy4aDjaVhjrKQcNkH6p6RRMCAMFPfHYgrcjDOdeKM1y6+FolJOEfJNHMtKUBft9xEvIXVGM0jfKnBQCsNR8b+s7k90Y/lbhbFwOATvNspPFUL4gDYpJIQH51qJki60iVHG8n6SGnISH17hIxNV4grFMJCYie409a6an5OBA+TA8HA+lQpyONh1pAIMA+99CAWLS+q5maNjUJU+frYRYjggXXf+EKDdHHQiKBkD1UIGZ911KlpVUoYfVu6sDZFSg01R256nxaAadhYxpkAu1ukYFa6qfVGSVvtqAr+Eeug79CCPB79McUJ5J5ojOkorxhJwPRc6qXhQ62eXMsVYEfO1GHc1Xh1MY/ZHOkM/ZgSCzgv1ajA9Ex59GGYRYa/E55tjdSSQqb70Ad8lYgus/om0ipszwCuUDDK5QgarmXfxsWrYqn9MxCnjIlWiFHbbbLjXq8oIhmm+dAUjfXg2TYSw5S/q2lfREh3Kg8RER+54sWZloCZmahLrX3QXCfpRxJPTMIogHrHE4NIr87xiaU0tuD9/X8tbh/bX8i1NrTbnPUZ3ErwSwzNSS16H4IB6IO0IPoWBYuUvM09Ja7cs6vm9K/fa2qJoEsAeH1h66+50G9Xg0Si/UuRFKj4xLEA23vEYSeVZHiBGzEcnTmpl4+tO7r98f1e65T83rxMaHBfia1HG3BwaExsbUTElu0feyZ3v1HTnpz+pwVq7YcOH72SpoLdfw9Eyv2DNK6tjrko451E4SuFX7CPG0vj/t7HIW5Gbf/SU66eO7kyRO7tnt7+OTJk2cvXkxKvpaSejczO6+g2OHSUEzXUBA67EuNlt9aQkBg+VUjCIsnKYJYv0Wjv9dQJLXV1hIk9dhgS0RQ7ThF+E8DQWKvGt5hm0C2MalIa+FtNmQEbW9RxJepYrR0GR3/DMQNXOpAWp034iAlNiifIMyuJ0YfNPrCF8SJ3YnEmpURiAnYuw6CtC/FeMXwrkWLwlpeRmq/SIegwH+uhx68rgrxmuFtYIKwTleQ2h1tISqo+r1GD28uxASjc78Mgnb9G6k9foElLIhcrZGDbzIRehtdZitB2l7m1OQ/FIK0IHYLJ2e1WYTWHoM7WlWMOsc4EhsbkQx5QcgmNzXn/USITzW4eaoQwVs5EmvWZkBiEPK9i5iMCBGC9xib1g1EZLM8SO2WZpAZ+M5y0FJYXwT2obHdekQE1tWF1MauhNRAGZ5GirsHEwCa5BnaBj8Rwi8guWfryA3Ux+5Qgv90UwUI3Gdor4OA6hROz09JggPTWDslmD7Gqj/2kZEVtRah1g2kd2RIcuD7qYsSzP04UHfQ0WlgZ8IE8JvB6TH9IToIXKZRgvbFYboLTTGwn1T9xc0vRHr3xQsPfH90UYKejdX1ZtliYMtA7yxxj4b0xl6C9CDwVw8lyE/UZvpSZsoTa3WBI8FH68sPqm7hlCAmt9EXGyxPTZKRYucVSwEg6ggtmDWgSkS1R6KrWvQBHaUpIQ1J/jkTGgCd79CCBdfS8wvybh6a/bi/HurKUo0TSHLOZdAB80fEeJm/p5e14sIlKWQDJyk6Ik4JoPZ1ohDzVlSrsFA5ss10I8VmfQ1ogWUlWeg58AiroAgDW6oj5aV8JHlrO6gBDKML8VgtYP51Hh87ZcqUid2ahKtlSjAuz1gdJSYhyUcGW4rQ3k0Y7mzzzh/3NPw3L7g0t6apDJ2M60qofvzWcpJyrrKhCLXTKON2jl5nLqrLvBpgXCtM+pngQIqdm21ogt9uysqxeGUz9X7KTOOaquimyR2kuPBu/PP6O3iDewlqmSuaslJ8HtlhXN+a9OK7hZP0XYI21Er3FESetqjFEyNnrDp+w6kZ1j9RehlbgiRvtLTBvMhjEHlGvgsR8d4Rw9JmWvURl4Y0T4Q2QJ08r7kv/+FDjT77vQxneWDO8EhfVnE+K5Dm2N36AFkxb3KPal5Amyf71PJZO+5i+RafXzfzxcbhVuaFOazBY8PfmTJl8pinG4WaAYB1txN1vJVCVNvsTfZ2lu10eezJv4xt+8QPmViRPP/yxo+er+lrYsxaZ+zPF7I1LJXnXvhhcIwp+iTSbBZEFAJXF3pSYQ14oYio3C1vtQ42dVlvRx1qeWe/GTNsey7HMvI7y1Zyoo53hkaERsa8KD8SLL9wclxp2ye3twBUGXCEo5Tm3waVQLXPvaioHkC9JFI8N7ZOezTSqgCr/tq5EpTTs/fHKwV67PMg53MA0O0OFa7kzdMei7MBAKiJXya7UU7Nz+dHoBWh63K9R/sCAEwv3hHPnXth1Zsd4/wYAAALevKnOxzl1Dn0cm0LaoGEl8o8B2/YAMDU7QoXiBfdPrV8bNtIK4NS1ZjhO/I4ymnZzvdahfCPLQKkTnU8B8crAAD115aI4cpK2vxBjwQbeGlr8VmSByU1//P7a+OfXAbIWO89qU0YAIB10GmnvjRXYfL2zwc0DWXgrRred3M+SqrJnjckBf/sQkDmH56DJx75F0Bgvz+dunFdXj2tR0KQCmVUWs657kFZLZvbMoR/eimg0e+eg+ebs38BsPhXt6a5K8SVl3Lwh6l9Em1QjpZGUy9qKK3O193ggWJAp62ew1PG+ZcCwKzhnV9euvN8Sk6JN47ctGtn9qxa8HbfDjWDbCYFytG32Zt7CzSU17LpVS1NsXru9hpE+7YnraWUqviFVm/YqlO3XqU+1bFlYq3oEH8zlHtI148PZmootV9mwhPlAHvITs9BnrOjd5R6Hz2rQYkDv72Uq6HsTgwrC+whez0HEe1nvuga46Mna3iDPnP2pzlRhu+CtsAetM+DENF55bfXO9cIMleY4hfR8Nl3fzmdy1GSC9rpC6wBhzzp3+5bR36bPvyxxtUCfH0sJlVVlVJVVTVbbf5hdTr0fW/Frss5Gsr0t+kKA6tHjleVrhVnpZzbt+XXb+fN/uL9yZMnfzh79narth+7mpHvQgnPCmkM0GaXpz1YFnSFzlhdNhsl+iBVaWC1+9GoUOxmaA3Q5hOjQb+mKQ6afeToj7nT1hzUWeeozx9JUB1UXeooT9FlUB6kLnZ0Z0lEfZA4oVxz9jWF/iB5RKneFN5paRBS3ivSGmd6IlQIKS8WKc0X9aBESHm1SGUO9bLUCIlPFipM3o0h6BEiDxepS9mzcdAkWPcUacvYBOgScPkpVXEW2lAn+4IDiuIsqQR9gj1gi5rEVtWARsHu9J3RkfJlNaFTsFp85GhIdE4NaBVQa6mjH2WT06FYSJ1Rph2lWRWgWkh8q0Q3Yo/GQ7lg3XFaM05eBe+WE+zzd6qF2dzH1jDYHb82OhHb0MKCisFqsCiqEYWjqsPTRQWkZRXrw7EHUqBoCD90Qht+HmhD1WCdu91oQumSmvB8cQFNP3L0IP/pRCgcKmaVaIEz2oLKIeGmI0qwoyGUDqGuX6tA8b2W2sGqOqNIARZVgt4ByQ8dNtLb1RaqB7v31zHZFVxvKx9Qc0yh5GLvxEP9EHf9EcGtqgACAPVXOkIz31cEBxD/5AmRmR8agwUI9fgoKi/zbQvwAMh87YS0nC9bggqIG/R5uahia5uBDEDVN08LqnR6dfABod7fR6WU83wKGAFUejVXRsfOC4EUQI+jAoquqAv/qQjWfPkceSQZzMCVxcKJrukaAjdq/SEac+CRNPhTTQiPkkzJ8o5h0AP9SsXi7LovEb5VFTK+k0r+jCbwsapgvykTs/mKCEiCLgUSyX+nCvytLlT8UiBf9QmDKNaz8vgx3QJT0K5AHJ/B/ypD8lfi+IQt9rPiWMIWNHWEYYbRBb8JI3YvX15wZFHShy/t8mVxujpfEr+XxbfxfMFrRhQTQZjeuZKI3cGYSj9LIqcbYzDcCGJHJmUuyBfEWosy6dvlYF4EZTBdDgUXk+aaEjEcbkqaRnvF8FMCaRKXiWEGSIP7pBC9nzats4WQ24s2VT4Xwo7atLHfFMKqRNpgQJkMXrJ4U32bCJzB4E1krggONyAObjcS+Kgic5rlSiDLZk7StwIwl4M5ofcEcKoZdTBQAF9U4E5Sof8baXEH7/s+5wqQ55mY38tuwJ6exX7v2yT2VN7r90aG2GMv9XuXgT14wPF30Sr86Zbj734Ef9K2+DrnXQJZC31d2YUEwgNRP3e8OoN6nvFzm8IMStvm48zzYBCW+rj8ARx63SNvO6txqHO+vC0Gh2KuSFv5vSSybZK2U51JxKZK28/JJIInNEkz48CiWmmSVnIVjarsk7QDTWikLpK0Dck0guGS9qzFo+ZFUlbaHTyKviplv1cnkm2LlE2PIxL7VMbMzSASvMgl7HQLKtUvlLDPKlApMFnC3rWoZNkkX9FBoJIyXb4OZ3IJesvX8jgy1ZSv+y0yqTmyZZqCTHBAtvbZdFrE5cpMBp3Ge+Sq/Do+dXbI1dl6fIrJlqtPI3zyuyBXr4FPbJNUFQ4hFMyUqj01GTXUI1OrbUZ1KZCo2ONgVK07EnW2D6WCzkvUtsqUgu0SNRecmi9P5XeR6hVNmk52JFWPImn6Lo1UrTKlaVKYVHE3pOkmkMrnvCxlt2QV/EeWvkqj1UJZmhCm1dtckm4ErfqXyFF2a151LpSjn6rwquFdOZoR5lXMFTm6C7wKOiZFxR2IZdssRfsqEcu0XIqWRYjFpkvR0zaxYLwU9QazeshQaQq12mgS9DOo1aBAfswEbsWnyk/0Dm5FJ8lPUUduVT0qPwcqcytwh/x8GOKWbbX8ZIFbpuXSE72JXDBberK7sGuK9Oyqxq4J0vNpmF0DpWcs2PW87ETvplcn2ckdRK9WJZJzsBG9mhZKzq9J9KqfJTnLQa+EDLkxr/Orxi25KbuJX9VT5Ca/F7+ikuVmfyN+hSbJzQ9Vgj7LE4I+w21+hZyVm/vBr6CjcjMk6FPYOuizv17Q59u0oM/KZIJVPS81E0MEC02SmucR9LmeYWFS4/RlWLXrMpPblmHVU2TmcH2G1bwtM5vTGFYvQ2Y+S2VYozyZWRbHsBZ2mZlsMawDl5k3wLBnUGbvp1h/qbmSYhNlxhlAsQ9lprgDw9jXMpPXmGE+v8rM6UyGRZyRmUOpDGtaKDPfJzJsNMrsOyGCmb+TGUcjECzsjMTw78CwllkSY29DsZEuiUkLpdgylNjbIQyznZKZ/BoMq39bZkqeZljvYpnRpjNsOpcZPEYwdSdKrTudX9HX5Aav4Vf7PMkZHqLXOE1y3o+n1zcouQcrs8t2SnaK2rGreo7smOuk1deW9vNO2XGH2X5/it6mPC/trVx6Nr/0vM/fpbcA7P/77//++xfCtuDtClsZAAA=";

/* ------------------------------- dati demo ------------------------------- */

const FASCE = [
  { k: "b1", l: "Sotto 1.5k" },
  { k: "b2", l: "1.5k – 2.5k" },
  { k: "b3", l: "2.5k – 4k" },
  { k: "b4", l: "Sopra 4k" },
];

// punto medio di ogni fascia: usato come iRating di riferimento del
// pilota quando non inserisce il proprio valore esatto
const FASCE_MEDIO = { b1: 1000, b2: 2000, b3: 3250, b4: 5000 };

// come si racconta ogni fascia in una frase, per i messaggi di forbice e
// per il confronto dichiarazione/dati sul profilo del coach
const FASCE_FRASE = {
  b1: "sotto 1.500 iR",
  b2: "tra 1.500 e 2.500 iR",
  b3: "tra 2.500 e 4.000 iR",
  b4: "sopra 4.000 iR",
};

const COACHES = [
  {
    naz: "IT", lingue: ["it", "en"],
    id: 1, numero: "14", foto: null, nome: "Marco Bertolini", cat: ["coperte"], tag: "vela", lic: "A", ir: 4820, prezzo: 45, fasciaDichiarata: "b2",
    auto: ["Ferrari 296 GT3", "Lamborghini Huracán GT3 EVO"], spec: ["Trail braking", "Qualifica"],
    obiettivi: ["frenata", "qualifica"], irMed: 412, gg: 30, tracciati: 14, agg: "6 ore fa",
    fasce: { b1: [520, 26, 4], b2: [470, 28, 6], b3: [210, 34, 3], b4: null },
    curva: [1980, 1972, 1990, 1966, 1974, 1985, 2040, 2120, 2185, 2240, 2318, 2372, 2396], start: 5,
    patto: null,
    bio: "Ex pilota kart, dieci anni su iRacing. Lavoro quasi solo sul punto di staccata: nella maggior parte dei casi il tempo che manca è lì, non nel setup.",
    metodo: ["Sessione 0: giro tuo, senza correzioni.", "Confronto telemetria curva per curva.",
      "Due curve alla volta, mai di più.", "Compito scritto tra una lezione e l'altra."],
    offerte: [{ ore: 4, prezzo: 170 }, { ore: 8, prezzo: 320 }, { ore: 12, prezzo: 450 }],
    fuso: "Europe/Rome", fasceOrarie: ["Feriali sera", "Weekend giorno", "Weekend sera"],
    slots: ["Gio 28 · 20:30", "Ven 29 · 21:00", "Sab 30 · 18:00", "Dom 31 · 20:00"],
    rec: [{ chi: "L. Moretti", auto: "Huracán GT3 · Monza", ir: 564, gg: 22,
      txt: "Mi ha smontato la staccata della prima variante e ricostruita in due sessioni." }],
  },
  {
    naz: "HR", lingue: ["hr", "en", "it"],
    id: 2, numero: "27", foto: null, nome: "Elena Kovač", cat: ["coperte"], tag: "kovi", lic: "A", ir: 5610, prezzo: 60, fasciaDichiarata: "b3",
    auto: ["Porsche 911 GT3 R (992)", "BMW M4 GT3 EVO"], spec: ["Race craft", "Traffico"],
    obiettivi: ["attacco_difesa", "passo_gara"], irMed: 508, gg: 34, tracciati: 11, agg: "2 ore fa",
    fasce: { b1: null, b2: [430, 30, 4], b3: [560, 32, 5], b4: [190, 44, 3] },
    curva: [3120, 3098, 3140, 3105, 3132, 3260, 3348, 3410, 3502, 3560, 3618, 3690, 3712], start: 4,
    patto: null,
    bio: "Il giro secco lo trovi da sola con la telemetria. Quello che non trovi da sola è cosa fare quando hai tre macchine attorno al giro 12.",
    metodo: ["Analisi delle tue ultime cinque gare.", "Doppiaggi e difesa pulita.",
      "In gara insieme, io in macchina con te.", "Debrief a caldo dopo la bandiera."],
    offerte: [{ ore: 4, prezzo: 225 }, { ore: 8, prezzo: 420 }, { ore: 12, prezzo: 600 }],
    fuso: "Europe/Rome", fasceOrarie: ["Feriali pomeriggio", "Feriali sera", "Weekend sera"],
    slots: ["Gio 28 · 16:00", "Sab 30 · 15:30", "Dom 31 · 17:00"],
    rec: [{ chi: "A. Rinaldi", auto: "M4 GT3 · Nürburgring", ir: 612, gg: 28,
      txt: "Ho smesso di buttare via gare al primo giro. Sembra poco, vale mezzo campionato." }],
  },
  {
    naz: "IT", lingue: ["it"],
    id: 3, numero: "08", foto: null, nome: "Davide Sanna", cat: ["coperte"], tag: "sanna_dvd", lic: "B", ir: 3240, prezzo: 35, fasciaDichiarata: "b1",
    auto: ["Lamborghini Huracán GT3 EVO", "Audi R8 LMS EVO II GT3"], spec: ["Setup", "Gomme"],
    obiettivi: ["setup", "gomme"], irMed: 260, gg: 28, tracciati: 22, agg: "1 giorno fa",
    fasce: { b1: [340, 24, 9], b2: [250, 30, 10], b3: [120, 38, 3], b4: null },
    curva: [1640, 1652, 1630, 1648, 1690, 1742, 1780, 1812, 1868, 1890, 1922, 1948, 1960], start: 3,
    patto: { ir: 200, gg: 60 },
    bio: "Faccio setup da otto anni. Non ti vendo il mio file: ti insegno a leggere le pressioni a caldo.",
    metodo: ["Partiamo dal tuo feedback, non dai numeri.", "Una modifica per volta, con run di controllo.",
      "Foglio di lavoro pista per pista.", "Alla fine il setup lo sai rifare senza di me."],
    offerte: [{ ore: 4, prezzo: 130 }, { ore: 8, prezzo: 250 }, { ore: 12, prezzo: 360 }],
    fuso: "Europe/Rome", fasceOrarie: ["Feriali sera", "Weekend sera"],
    slots: ["Ven 29 · 21:30", "Sab 30 · 22:00", "Lun 1 · 21:00"],
    rec: [{ chi: "F. Curci", auto: "Huracán GT3 · Monza", ir: 284, gg: 31,
      txt: "Due sessioni e ho capito che il problema era il differenziale, non il posteriore." }],
  },
  {
    naz: "IT", lingue: ["it", "es"],
    id: 4, numero: "31", foto: null, nome: "Giulia Ferraro", cat: ["coperte"], tag: "giu_f", lic: "B", ir: 2880, prezzo: 25, fasciaDichiarata: "b1",
    auto: ["Ferrari 296 GT3"], spec: ["Fondamentali", "Licenza D"],
    obiettivi: ["traiettorie", "frenata"], irMed: 640, gg: 26, tracciati: 19, agg: "4 ore fa",
    fasce: { b1: [720, 22, 12], b2: [540, 28, 6], b3: null, b4: null },
    curva: [1180, 1164, 1192, 1150, 1210, 1298, 1372, 1450, 1524, 1608, 1690, 1748, 1802], start: 4,
    patto: { ir: 300, gg: 60 },
    bio: "Lavoro con chi ha appena comprato la GT3 e non capisce perché va fuori a ogni curva.",
    metodo: ["Prima le basi: sguardo, riferimenti, rilascio del freno.", "Niente dati finché il giro non è pulito.",
      "Obiettivo: chiudere gare intere senza incidenti.", "Poi, e solo poi, cerchiamo il tempo."],
    offerte: [{ ore: 4, prezzo: 95 }, { ore: 8, prezzo: 180 }, { ore: 12, prezzo: 264 }],
    fuso: "Europe/Rome", fasceOrarie: ["Weekend giorno", "Weekend sera"],
    slots: ["Sab 30 · 10:30", "Sab 30 · 12:00", "Dom 31 · 11:00"],
    rec: [{ chi: "M. Loprete", auto: "296 GT3 · Watkins Glen", ir: 806, gg: 24,
      txt: "Ero fermo in D da sei mesi. In cinque settimane sono passato in C." }],
  },
  {
    naz: "GB", lingue: ["en"],
    id: 5, numero: "52", foto: null, nome: "Tom Reeves", cat: ["coperte"], tag: "reeves", lic: "A", ir: 6110, prezzo: 70, fasciaDichiarata: "b4",
    auto: ["Acura ARX-06 GTP", "Mercedes-AMG GT3 2020", "BMW M4 GT3 EVO"], spec: ["Endurance", "Ritmo di stint"],
    obiettivi: ["passo_gara", "strategia"], irMed: 300, gg: 40, tracciati: 9, agg: "8 ore fa",
    fasce: { b1: null, b2: null, b3: [380, 36, 5], b4: [240, 42, 3] },
    curva: [3980, 3962, 3990, 4010, 4055, 4098, 4140, 4188, 4210, 4262, 4290, 4318, 4340], start: 3,
    patto: null,
    bio: "Nelle endurance non vince chi è più veloce, vince chi consegna trenta giri uguali.",
    metodo: ["Simulazione di stint completo.", "Deviazione tra i giri, non il giro migliore.",
      "Procedure pit e cambi guida.", "Piano gara scritto per il tuo evento."],
    offerte: [{ ore: 4, prezzo: 265 }, { ore: 8, prezzo: 500 }, { ore: 12, prezzo: 720 }],
    fuso: "America/New_York", fasceOrarie: ["Weekend giorno", "Weekend sera"],
    slots: ["Sab 30 · 20:00", "Dom 31 · 19:00"],
    rec: [{ chi: "Team Aversa", auto: "AMG GT3 · Sebring 12h", ir: 226, gg: 44,
      txt: "Ci ha riscritto le procedure di pit. Finita la 12h senza un danno." }],
  },
  {
    naz: "FI", lingue: ["fi", "en", "sv"],
    id: 6, numero: "07", foto: null, nome: "Niko Aaltonen", cat: ["coperte"], tag: "aalto", lic: "A", ir: 7020, prezzo: 85, fasciaDichiarata: "b4",
    auto: ["Porsche 911 GT3 R (992)", "Mercedes-AMG GT3 2020"], spec: ["Qualifica", "Trail braking"],
    obiettivi: ["qualifica", "frenata"], irMed: 210, gg: 35, tracciati: 6, agg: "3 giorni fa",
    fasce: { b1: null, b2: null, b3: [180, 38, 3], b4: [260, 32, 4] },
    curva: [4820, 4796, 4840, 4812, 4858, 4902, 4940, 4988, 5010, 5044, 5062, 5090, 5110], start: 4,
    patto: null,
    bio: "Prendo solo piloti già sotto il secondo dal riferimento. Se sei più lontano, ti faccio perdere tempo e soldi.",
    metodo: ["Solo giro secco.", "Confronto sui canali freno e sterzo.",
      "Tre curve chiave per pista.", "Sessione singola, torni quando serve."],
    offerte: [{ ore: 4, prezzo: 320 }, { ore: 8, prezzo: 600 }, { ore: 12, prezzo: 860 }],
    fuso: "Europe/London", fasceOrarie: ["Feriali sera", "Weekend sera"],
    slots: ["Ven 29 · 19:00", "Dom 31 · 18:30"],
    rec: [{ chi: "R. Halme", auto: "911 GT3 R · Road Atlanta", ir: 188, gg: 30,
      txt: "Tre curve, una sessione, quattro decimi. Caro, ma sa dove guardare." }],
  },
  {
    naz: "IT", lingue: ["it", "en"],
    id: 7, numero: "19", foto: null, nome: "Andrea Pili", cat: ["scoperte"], tag: "pili_a", lic: "A", ir: 4180, prezzo: 40, fasciaDichiarata: "b1",
    auto: ["Dallara F3", "Super Formula Lights", "Ray FF1600"], spec: ["Monoposto", "Staccata"],
    obiettivi: ["frenata", "traiettorie"], irMed: 380, gg: 32, tracciati: 8, agg: "1 giorno fa",
    fasce: { b1: [430, 28, 3], b2: [400, 32, 4], b3: null, b4: null },
    curva: [2260, 2242, 2274, 2250, 2288, 2340, 2402, 2456, 2510, 2548, 2596, 2632, 2660], start: 4,
    patto: null,
    bio: "In monoposto non puoi nasconderti dietro il setup. O gestisci il rilascio del freno o giri lento, punto.",
    metodo: ["Partiamo dalla Ray, sempre, anche se corri in F3.", "Un solo canale alla volta: prima il freno.",
      "Niente aero finché il piede non è pulito.", "Test settimanale sulla stessa pista, per misurare."],
    offerte: [{ ore: 4, prezzo: 150 }, { ore: 8, prezzo: 290 }, { ore: 12, prezzo: 420 }],
    fuso: "Europe/Rome", fasceOrarie: ["Feriali pomeriggio", "Weekend giorno"],
    slots: ["Ven 29 · 19:30", "Sab 30 · 17:00", "Dom 31 · 21:30"],
    rec: [{ chi: "G. Petrosino", auto: "Dallara F3 · Silverstone", ir: 402, gg: 29,
      txt: "Venivo dalle GT e frenavo come un camion. Mi ha rifatto il piede da zero." }],
  },
];

/* ---------------------- "Il mio percorso" — dati pilota (mock) ----------------------
   Tre fonti tenute separate, come da spec:
   - PERCORSO: dati CORDA (interni) — disponibili subito, nessuna API esterna.
   - Calendari di stagione iRacing: reali, in src/calendari.ts (filtro in Trova
     coach e "Serie che corri" nella Scheda Pilota).
   - I riquadri "strato 2" (curva iRating, ultime gare, licenza/SR) non hanno dati
     mock qui apposta: restano nello stato "Collega il tuo account iRacing" finché
     l'integrazione vera non c'è.
   ------------------------------------------------------------------------------- */


// il pilota mostrato nella demo (header, "Pilota" nella stanza sessione, Scheda
// Pilota, ecc.). Tutto qui sotto arriva dall'account iRacing collegato: senza
// collegamento non c'è iR verificato, e il matching non puo' calcolarsi — non
// esiste piu' un valore autodichiarato da mostrare nel frattempo.
const PILOTA_DEMO = {
  nome: "L. Moretti", numero: "61", foto: null, ir: 1842, licenza: "A 3.87", anniPiattaforma: 3,
};

const PERCORSO = {
  oreAcquistate: 20,
  oreResidue: 6,
  sessioniTotali: 12,
  coachAttualeId: 1, // Marco Bertolini
  dalCoachAttuale: "2026-08-02",
  sessioniConAttuale: 4,
  storicoCoach: [
    { coachId: 3, periodo: "mag – lug 2026", sessioni: 5, irGuadagnato: 180, auto: ["Lamborghini Huracán GT3 EVO"] },
    { coachId: 4, periodo: "mar – apr 2026", sessioni: 3, irGuadagnato: 90, auto: ["Ferrari 296 GT3"] },
  ],
  prenotazioni: [
    { id: "p1", data: "2026-09-05", coachId: 1, orario: "20:30" },
    { id: "p2", data: "2026-09-19", coachId: 1, orario: "21:00" },
  ],
  // origine: "coach" = consiglio scritto dal coach in sessione, "chat" = riga
  // di chat che il pilota si è segnato — restano distinguibili in lista (punto 4)
  note: [
    { id: "n1", coachId: 1, data: "2026-08-30", pista: "Monza", origine: "coach",
      testo: "Prima variante: stai ancora frenando dritta.", fatto: false },
    { id: "n2", coachId: 1, data: "2026-08-30", pista: "Monza", origine: "coach",
      testo: "Lesmo 1: entri lunga per compensare il sottosterzo.", fatto: false },
    { id: "n3", coachId: 1, data: "2026-08-23", pista: null, origine: "coach",
      testo: "Parabolica: qui vai bene, non toccare niente.", fatto: true },
  ],
};

/* ---------------------------- modalità live ----------------------------
   Con il backend collegato (VITE_API_URL) i dati del percorso arrivano dal
   server; senza, si usa PERCORSO della demo. Le schermate leggono perc(). */
const LIVE_PERCORSO = {
  coachAttualeId: null as any, dalCoachAttuale: "", sessioniConAttuale: 0, storicoCoach: [] as any[],
};
const perc = () => (modoLive ? LIVE_PERCORSO : PERCORSO);

/* Regole correnti dal server: le costanti del browser smettono di essere la
   fonte di verità e diventano solo una copia per la visualizzazione. */
function applicaRegole(r) {
  TETTO_ORE_MENSILI = r.tetto_ore;
  FINESTRA_CANCELLAZIONE_ORE = r.finestra_cancellazione_ore;
  COMMISSIONE_CORDA_PCT = r.commissione_bp / 10000;
  COMMISSIONE_SCAGLIONI = r.commissione_scaglioni || [];
  // la tabella dei piani è costruita all'avvio: il piano base segue il server
  COMMISSIONI_PIANO.free = COMMISSIONE_CORDA_PCT;
  ACCESSO_ANTICIPATO = !!r.accesso_anticipato;
}

/* --------------------------- chat coach ↔ pilota (mock) ---------------------------
   Un thread per relazione coach<->pilota, tenuto in CORDA — l'alternativa a spostare
   la logistica su Discord. Solo testo per ora: niente allegati/vocali/reazioni. */

const CHAT_THREADS = {
  1: [
    { id: "m1", da: "coach", testo: "Ciao! Tutto pronto per la sessione di sabato?", quando: "2026-08-29T18:20:00", letto: false },
    { id: "m2", da: "pilota", testo: "Sì, però possiamo spostarla a domenica sera?", quando: "2026-08-29T18:32:00", letto: true },
    { id: "m3", da: "coach", testo: "Va bene, domenica 20:00. Porta la Ferrari, lavoriamo ancora sulla prima variante di Monza.", quando: "2026-08-29T18:40:00", letto: false },
  ],
};

// quanti messaggi del coach non sono ancora stati letti — il badge "nuovo
// messaggio" richiesto dalla spec; chatLetti tiene i thread già aperti in sessione
// non letti = messaggi del coach oltre a quanti ne erano gia' arrivati l'ultima
// volta che il pilota ha aperto quel thread (snapshot, non un flag per
// messaggio): cosi' un nuovo messaggio dopo la chiusura torna a contare
function nonLettiDi(coachId, msgs, lettiSnapshot) {
  if (!coachId) return 0;
  const daCoach = (msgs[coachId] || []).filter((m) => m.da === "coach").length;
  return Math.max(0, daCoach - (lettiSnapshot[coachId] || 0));
}

// gancio per le push notification quando ci sara' l'app companion — oggi non fa
// nulla, va collegato quando esiste un client capace di riceverle (punto 1)
function inviaPushNotifica(coachId, testo) {}

const CATEGORIE = [
  { k: "tutte", l: "Tutte le categorie" },
  { k: "coperte", l: "Ruote coperte · GT, prototipi, turismo" },
  { k: "scoperte", l: "Ruote scoperte · Monoposto" },
];

// vetture per macro-categoria, raggruppate per tipologia: i gruppi diventano
// gli <optgroup> del filtro vettura
const AUTO_PER_CAT = {
  coperte: {
    "GT3": [
      "Ferrari 296 GT3", "Porsche 911 GT3 R (992)", "BMW M4 GT3 EVO",
      "Mercedes-AMG GT3 2020", "Audi R8 LMS EVO II GT3", "Lamborghini Huracán GT3 EVO",
      "Chevrolet Corvette Z06 GT3.R", "Ford Mustang GT3", "McLaren 720S GT3 EVO",
      "Acura NSX GT3 EVO 22", "Aston Martin Vantage GT3 EVO",
    ],
    "GT4": [
      "BMW M4 G82 GT4 Evo", "Ford Mustang GT4", "McLaren 570S GT4",
      "Mercedes-AMG GT4", "Aston Martin Vantage GT4", "Porsche 718 Cayman GT4 Clubsport MR",
    ],
    "GTP": [
      "Acura ARX-06 GTP", "BMW M Hybrid V8", "Cadillac V-Series.R GTP",
      "Ferrari 499P", "Porsche 963 GTP",
    ],
    "Prototipi": [
      "Dallara P217", "Ligier JS P320", "HPD ARX-01c", "Radical SR10",
    ],
    "GTE": [
      "BMW M8 GTE", "Chevrolet Corvette C8.R GTE", "Ferrari 488 GTE",
      "Ford GTE", "Porsche 911 RSR",
    ],
    "TCR": [
      "Audi RS3 LMS Gen2 TCR", "Honda Civic Type R TCR",
      "Hyundai Elantra N TCR", "Hyundai Veloster N TCR",
    ],
    "Cup e monomarca": [
      "BMW M2 CS Racing", "BMW M2 Racing (G87)", "Ferrari 296 Challenge", "Global Mazda MX-5 Cup",
      "Porsche 911 Cup (992.2)", "Porsche Mission R", "Renault Clio",
      "SCCA Spec Racer Ford", "Toyota GR86", "Legends Ford '34 Coupe",
    ],
    "Turismo e stock": [
      "Cadillac CTS-V Racecar", "Kia Optima",
      "Stock Car Brasil Chevrolet Cruze", "Stock Car Brasil Toyota Corolla",
      "Supercars Chevrolet Camaro Gen 3", "Supercars Ford Mustang Gen 3",
    ],
    "Storiche": [
      "Aston Martin DBR9 GT1", "Audi 90 GTO", "Chevrolet Corvette C6.R GT1",
      "Ford GT GT2", "Nissan GTP ZX-T",
    ],
  },
  scoperte: {
    "Junior": [
      "Formula Vee", "Ray FF1600", "USF 2000",
      "Skip Barber Formula 2000", "FIA F4",
    ],
    "Formula 3": [
      "Dallara F3", "Super Formula Lights", "Dallara IL-15",
    ],
    "Top Formula": [
      "Dallara IR18", "Dallara iR-01", "Super Formula SF23 - Honda",
      "Super Formula SF23 - Toyota", "Mercedes-AMG W13 E Performance",
    ],
    "Storiche": [
      "Lotus 49", "Lotus 79",
    ],
  },
};

const TUTTE = "Tutte le vetture";

// i gruppi (nome sotto-categoria + vetture) di una macro-categoria, o di
// entrambe per "tutte" — usati sia per il filtro sia per l'elenco piatto
const gruppiDi = (cat) => {
  if (cat === "coperte") return Object.entries(AUTO_PER_CAT.coperte);
  if (cat === "scoperte") return Object.entries(AUTO_PER_CAT.scoperte);
  return [...Object.entries(AUTO_PER_CAT.coperte), ...Object.entries(AUTO_PER_CAT.scoperte)];
};

const autoDi = (cat) => gruppiDi(cat).flatMap(([, auto]) => auto);

// selezionabili nel filtro fino a un massimo di 4 (vedi MAX_OBIETTIVI)
const OBIETTIVI = [
  { k: "frenata", l: "Gestione frenata" },
  { k: "periferiche", l: "Consulenza su periferiche" },
  { k: "uscita_curve", l: "Uscita curve" },
  { k: "traiettorie", l: "Percorrenza e traiettorie" },
  { k: "nuovo_circuito", l: "Apprendere un nuovo circuito" },
  { k: "bagnato", l: "Guida sul bagnato" },
  { k: "gomme", l: "Gestione gomme" },
  { k: "setup", l: "Creazione setup" },
  { k: "qualifica", l: "Preparazione qualifica" },
  { k: "passo_gara", l: "Passo gara" },
  { k: "attacco_difesa", l: "Attacco e difesa" },
  { k: "strategia", l: "Supporto strategico" },
  { k: "altro", l: "Altro" },
];

const MAX_OBIETTIVI = 4;

// estremi dello slider del prezzo orario
const PREZZO_MIN = 9.99;
const PREZZO_MAX = 99;

/* ------------------ portafoglio ore: configurazione ------------------
   Numeri veri, non sparsi nel codice: il pilota non paga a sessione, ricarica
   un portafoglio di ore che poi alloca prenotando. Pagamento e integrazione
   Stripe restano simulati in questo giro, ma stati e saldo sono reali. */
let COMMISSIONE_CORDA_PCT = 0.18; // placeholder, sostituira' la commissione reale
// scaglioni per coppia pilota–coach (dal server); vuoto = commissione fissa
let COMMISSIONE_SCAGLIONI: { da_ore: number; bp: number }[] = [];
const pctBp = (bp) => `${tr((bp / 100).toLocaleString(locale(), { maximumFractionDigits: 1 }))}%`;
/* "15% fino a 10 ore · 12% fino a 40 · 8% oltre" */
function testoScaglioni() {
  const sc = COMMISSIONE_SCAGLIONI;
  return sc.map((x, i) => (i < sc.length - 1
    ? t(i === 0 ? "{0} fino a {1} ore" : "{0} fino a {1}", pctBp(x.bp), sc[i + 1].da_ore)
    : t("{0} oltre", pctBp(x.bp)))).join(" · ");
}
let TETTO_ORE_MENSILI = 100; // saldo massimo consentito nel portafoglio
const DURATA_SESSIONE_ORE = 1; // ogni sessione prenotata vale 1 ora dal portafoglio
// accesso anticipato (dal server): coach già registrabili, acquisti chiusi,
// al posto di "Compra" la lista d'attesa
let ACCESSO_ANTICIPATO = false;
let FINESTRA_CANCELLAZIONE_ORE = 24; // sotto questa soglia, cancellare non rimborsa

// logistica della Scheda Pilota: lingua e fuso, stessa idea di FASCE_ORARIE
const LINGUE = [
  { k: "it", l: "Italiano" }, { k: "en", l: "English" }, { k: "es", l: "Español" },
  { k: "de", l: "Deutsch" }, { k: "fr", l: "Français" },
];
/* Nazionalità e lingue del coach: codici ISO, nomi dati dal browser nella
   lingua del sito. LINGUE_COACH è la stessa lista del server
   (LINGUE_COACHING in server/src/auth/auth.ts): si cambiano insieme. */
const LINGUE_COACH = ["it", "en", "es", "fr", "de", "pt", "nl", "pl", "hr", "sl", "cs", "hu", "ro", "el",
  "sv", "da", "no", "fi", "tr", "ja"];
const PAESI = ["IT", "SM", "CH", "GB", "IE", "US", "CA", "ES", "FR", "DE", "AT", "PT", "NL", "BE", "LU", "PL", "CZ", "SK", "HU", "RO",
  "HR", "SI", "RS", "BG", "GR", "SE", "NO", "DK", "FI", "EE", "LV", "LT", "TR", "MX", "BR", "AR", "CL", "AU", "NZ", "JP", "ZA"];
const nomiIntl = (tipo) => { try { return new Intl.DisplayNames([linguaCorrente()], { type: tipo }); } catch { return null; } };
const nomeLingua = (k) => { const n = nomiIntl("language")?.of(k) || k.toUpperCase(); return n.charAt(0).toUpperCase() + n.slice(1); };
const nomePaese = (k) => (k && nomiIntl("region")?.of(k)) || k || "";
const bandiera = (k) => (k && /^[A-Z]{2}$/.test(k) ? String.fromCodePoint(...[...k].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65)) : "");
// "italiano e inglese" / "Italian and English": nomi come nel mezzo di una frase
const elencoLingue = (lingue) => {
  const nomi = (lingue || []).map((k) => nomiIntl("language")?.of(k) || k.toUpperCase());
  try { return new (anyOf(Intl)).ListFormat([linguaCorrente()], { type: "conjunction" }).format(nomi); } catch { return nomi.join(", "); }
};
const ordinaLingue = () => ["it", "en", ...LINGUE_COACH.filter((k) => k !== "it" && k !== "en").sort((a, b) => nomeLingua(a).localeCompare(nomeLingua(b)))];
const FUSI = ["Europe/Rome", "Europe/London", "America/New_York", "America/Los_Angeles", "Australia/Sydney"];
// scarto in ore da UTC di ogni fuso — un solo valore fisso per fuso, niente
// calendario delle date legali reali: basta a mostrare "orario del coach"
// come annotazione nel calendario di allocazione, senza la complessita' di
// una conversione fusi-orari completa per un dato puramente informativo
const FUSI_OFFSET = { "Europe/Rome": 2, "Europe/London": 1, "America/New_York": -4, "America/Los_Angeles": -7, "Australia/Sydney": 10 };
const FUSO_PILOTA_DEFAULT = "Europe/Rome"; // la Scheda Pilota lo rende personalizzabile, ma quel valore e' locale al componente e non arriva qui

/* -------------------- calendario di allocazione ore: configurazione --------------------
   Ponte verso il vero calendario del coach (non ancora costruito): la disponibilita'
   si deriva dalle fasce orarie dichiarate (le stesse del questionario candidatura),
   non da uno slot-by-slot reale. orariDiFascia() e' l'UNICO punto che va sostituito
   quando esistera' un calendario coach vero — il resto del componente lavora già
   per slot orari singoli e non deve cambiare. */
const ORA_CALENDARIO_INIZIO = 8; // 08:00
const ORA_CALENDARIO_FINE = 22; // fino a 21:00-22:00, ultimo slot prenotabile alle 21:00
const GIORNI_SETTIMANA = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

// a quale fascia dichiarata appartiene un'ora di un certo giorno — bridge
// mock: quando esistera' la disponibilita' reale del coach, questa funzione
// si sostituisce con una vera lettura del suo calendario, senza toccare il
// resto del componente (che ragiona gia' per singolo slot ora+giorno)
function fasciaDiOrario(dataJs, ora) {
  const weekend = dataJs.getDay() === 0 || dataJs.getDay() === 6;
  if (!weekend) {
    if (ora >= 8 && ora < 12) return t("Feriali mattina");
    if (ora >= 12 && ora < 18) return t("Feriali pomeriggio");
    if (ora >= 18 && ora < 23) return t("Feriali sera");
  } else {
    if (ora >= 9 && ora < 18) return t("Weekend giorno");
    if (ora >= 18 && ora < 23) return t("Weekend sera");
  }
  return null;
}

/* ---------------------------------- stile ---------------------------------- */

const CSS = `
/* ==================================================================
   CORDA — direzione "Muretto box"
   L'app si legge come la torre dei tempi vista dal muretto: righe dense,
   numeri in colonna, colore solo quando un dato cambia significato.
   Marchio anonimo: al posto dei volti, targhe con il numero di gara
   (il coach puo' sostituirla con una sua foto, vedi <Identita>).

   Una sola famiglia, Archivo, variabile in larghezza: i titoli si
   allargano come le scritte di una livrea (wdth 125), il testo resta a
   100, i numeri si stringono (wdth 80-90) con cifre tabellari.

   Colore = significato, come nei settori di un giro:
   - viola   --viola  il dato migliore della lista, selezione, focus
   - verde   --verde  iR guadagnato, Consigliato, esito positivo
   - giallo  --ambra  Avviso, attenzione
   - rosso   --distr2 solo azioni distruttive
   Il primario non ha colore: e' gesso pieno.
   ================================================================== */
@import url('https://fonts.googleapis.com/css2?family=Archivo:ital,wdth,wght@0,62..125,100..900;1,62..125,100..900&display=swap');

html,body{margin:0;padding:0;-webkit-text-size-adjust:100%;text-size-adjust:100%;
  max-width:100%;overflow-x:hidden;background:#181B20}

.crd{
  --fT:'Archivo',system-ui,sans-serif;
  /* superfici */
  --nero:#181B20; --nero2:#20242A; --nero3:#272C33;
  --bordo:#323841; --bordoForte:#4A525D; --bordoTenue:#2A2F36;
  /* testo */
  --bianco:#E9EBEE; --grigio:#A3AAB4; --grigio2:#80888F;
  /* targa */
  --targa:#F1F0EA; --suTarga:#14161A; --catGT:#3B7BF0; --catF:#E8862E;
  /* settori */
  --viola:#B08BFF; --violaSoft:rgba(176,139,255,.12);
  --verde:#4CC98A; --verdeSoft:rgba(76,201,138,.12);
  --ambra:#F2C84B; --ambraSoft:rgba(242,200,75,.11);
  --oro:#8E96A1; --oroSoft:rgba(142,150,161,.12);
  --distr:#EF5A52; --distr2:#F27770; --distrSoft:rgba(239,90,82,.11);
  /* nomi storici, rimappati: "rosso"/"blu" erano marchio e primario,
     ora entrambi sono il gesso pieno; il loro testo d'accento e' viola */
  --rosso:var(--bianco); --rosso2:var(--viola); --rossoSoft:var(--violaSoft);
  --blu:var(--bianco); --blu2:var(--viola); --bluSoft:var(--violaSoft);
  --rossoHover:#FFFFFF; --bluHover:#FFFFFF;
  --suMarchio:#14161A; --suPieno:#14161A; --suStato:#14161A;
  --eroe:var(--verde); --linea:var(--bordoForte);
  --navFondo:rgba(24,27,32,.94);
  --trama:rgba(255,255,255,.025);
  background:var(--nero); color:var(--bianco); min-height:100%;
  font-family:var(--fT); font-variation-settings:"wdth" 100;
  -webkit-font-smoothing:antialiased; line-height:1.5;
}
.crd *{box-sizing:border-box}
/* regola globale anti-overflow (fix layout mobile, giro definitivo): il
   default CSS di un figlio flex/grid e' min-width:auto, cioe' "non
   restringerti sotto la larghezza del tuo contenuto" — e' la causa n.1 di
   etichette tagliate/righe che sforano, perche' un testo lungo in una
   riga stretta preferisce sforare piuttosto che andare a capo. Azzerarlo
   qui, una volta per tutta l'app, vuol dire che ogni testo dentro un
   flex/grid puo' SEMPRE restringersi e andare a capo prima di sforare —
   vale per i componenti di oggi e per quelli scritti domani, non serve
   ricordarsene schermata per schermata. Un elemento con una larghezza
   esplicita (es. .targa{min-width:52px}) non ne risente: min-width:0 conta solo
   quando qualcosa lo starebbe comunque comprimendo sotto il suo contenuto. */
.crd *{min-width:0}
/* titoli larghi come una livrea; il corpo resta a larghezza normale */
.crd h1,.crd h2,.crd h3{font-family:var(--fT);font-weight:800;font-variation-settings:"wdth" 125;line-height:1;margin:0;letter-spacing:-.02em}
/* niente font monospace: il "misurato" è l'allineamento tabulare (due cifre
   si confrontano in colonna, prima/dopo una sessione o un'allocazione), non
   un alfabeto da terminale — il font resta quello del corpo del testo */
.mn{font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1;font-weight:700;font-variation-settings:"wdth" 90}
.w{max-width:1080px;margin:0 auto;padding:0 20px}
/* didascalia, non eyebrow urlata: maiuscolo/tracking largo restano ai
   badge di stato veri (.stato, .irTag) — qui è solo un titoletto in
   maiuscolo naturale, un po' più marcato del testo attorno */
.eyebrow{font-family:var(--fT);font-size:14px;font-weight:600;color:var(--grigio2);margin-bottom:6px}

/* ---- barra ---- */
.nav{position:sticky;top:0;z-index:40;background:var(--navFondo);backdrop-filter:blur(10px);border-bottom:1px solid var(--bordo)}
/* flex-wrap qui e' innocuo su desktop (il contenuto entra sempre su una riga
   entro i 1080px di .w): serve solo da rete di sicurezza per il breakpoint
   mobile qui sotto, che forza --navcta a andare a capo su riga propria */
.navin{display:flex;align-items:center;gap:10px 18px;flex-wrap:wrap;min-height:62px}
.brand{font-family:var(--fT);font-weight:800;font-size:21px;letter-spacing:.14em;cursor:pointer;
  background:none;border:0;color:var(--bianco);padding:0}
.brand i{color:var(--rosso2);font-style:normal}
.navlinks{display:none;gap:22px;margin-left:14px}
@media(min-width:820px){.navlinks{display:flex}}
.navlinks button{background:none;border:0;color:var(--grigio);font-size:14px;cursor:pointer;font-family:inherit;padding:4px 0}
.navlinks button:hover{color:var(--bianco)}
.navlinks button[data-on="1"]{color:var(--bianco)}
.linkVetrina{display:inline-block;margin-top:16px;background:none;border:0;padding:6px 0;color:var(--viola);font:inherit;font-size:15px;font-weight:600;cursor:pointer;text-align:left}
.vetrina{padding-bottom:48px}
.vetrinaLead{max-width:720px;margin-top:6px}
.vetrinaPunti{list-style:none;padding:0;margin:18px 0 8px;display:grid;gap:10px}
.vetrinaPunti li{padding:12px 14px;border:1px solid var(--bordo);border-radius:3px;background:var(--nero2);color:var(--grigio);font-size:14.5px;line-height:1.5}
.vetrinaPunti b{color:var(--bianco)}
.vetrinaFiltri{display:grid;gap:0 14px;margin-top:18px}
.vetrinaGriglia{display:grid;gap:14px;margin-top:14px}
.vetrinaCard{border:1px solid var(--bordo);border-radius:4px;background:var(--nero2);padding:18px;display:flex;flex-direction:column;gap:14px;min-width:0}
.vetrinaTesta{display:flex;gap:14px;align-items:center;min-width:0}
.vetrinaNome{min-width:0;display:flex;flex-direction:column;gap:4px}
.vetrinaNome h2{margin:0;font-size:20px;line-height:1.2}
.vetrinaNumeri{display:grid;grid-template-columns:1fr 1fr;gap:10px;border-top:1px solid var(--bordo);border-bottom:1px solid var(--bordo);padding:12px 0}
.vetrinaNumeri div{display:flex;flex-direction:column;gap:2px}
.vetrinaNumeri b{font-size:24px;color:var(--bianco)}
.vetrinaNumeri div:first-child b{color:var(--verde)}
.vetrinaNumeri span{font-size:12.5px;color:var(--grigio2)}
.vetrinaBio{margin:0;color:var(--grigio);font-size:14.5px;line-height:1.6}
.vetrinaBio.corta{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.vetrinaPacchetti{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:14px;color:var(--grigio)}
.vetrinaPacchetti b{color:var(--bianco)}
.vetrinaAzioni{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;margin-top:auto}
.vetrinaAzioni .b{flex:1 1 220px}
.vetrinaVuota{margin-top:18px}
.vetrinaDuo{margin-top:34px;display:grid;gap:14px}
.vetrinaDuo h3{margin:0 0 8px}
.vetrinaDuo p{color:var(--grigio);font-size:14.5px;line-height:1.6;margin:0 0 14px}
@media (min-width:700px){.vetrinaPunti{grid-template-columns:repeat(3,1fr)}.vetrinaFiltri{grid-template-columns:1fr 1fr;max-width:640px}.vetrinaGriglia{grid-template-columns:1fr 1fr}.vetrinaDuo{grid-template-columns:1fr 1fr}}
@media (min-width:1100px){.vetrinaGriglia{grid-template-columns:repeat(3,1fr)}}
.navcta{margin-left:auto;display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end}
.lingSel{position:relative;display:inline-flex;align-items:center;border:1px solid var(--bordo);border-radius:999px;min-height:40px;padding:0 12px;cursor:pointer}
.lingSel span{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;letter-spacing:.06em;color:var(--viola)}
.lingSel select{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;font-size:16px;border:0}
.lingSel:focus-within{outline:2px solid var(--viola);outline-offset:1px}
.temaSelect{background:var(--nero2);border:1px solid var(--bordo);color:var(--grigio);max-width:100%;
  font-family:var(--fT);font-size:11px;padding:6px 8px;border-radius:2px;cursor:pointer}

/* ---- bottoni ---- */
.b{font-family:var(--fT);font-weight:600;font-size:14px;letter-spacing:.01em;
  padding:11px 18px;border:1px solid transparent;cursor:pointer;border-radius:3px;transition:background .15s,border-color .15s}
.b:focus-visible{outline:2px solid var(--bianco);outline-offset:2px}
.b-rosso{background:var(--rosso);color:var(--suMarchio)}
.b-rosso:hover{background:var(--rossoHover)}
.b-blu{background:var(--blu);color:var(--suPieno)}
.b-blu:hover{background:var(--bluHover)}
.b-distr{background:var(--distr);color:var(--suPieno)}
.b-distr:hover{background:var(--distr2)}
.b-ghost{background:transparent;border-color:var(--bordoForte);color:var(--bianco)}
.b-ghost:hover{border-color:var(--grigio)}
.b-lg{padding:15px 26px;font-size:16px;width:100%}
@media(min-width:640px){.b-lg{width:auto}}

/* ---- slot media ---- */
.slot{position:relative;width:100%;border:1px dashed var(--bordo);background:
  repeating-linear-gradient(135deg,transparent,transparent 9px,var(--trama) 9px,var(--trama) 18px),var(--nero2);
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:18px;text-align:center}
.slot code{font-size:12px;letter-spacing:.1em;color:var(--grigio);
  border:1px solid var(--bordo);padding:3px 9px}
.slot p{margin:0;font-size:12.5px;color:var(--grigio2);max-width:34ch;line-height:1.45}
.slot span{font-family:var(--fT);font-size:10.5px;color:var(--bordo);letter-spacing:.1em}
.slot video,.slot img{width:100%;height:100%;object-fit:cover;display:block}
.mediaPlay{position:absolute;inset:0;margin:auto;width:64px;height:64px;border-radius:50%;border:0;background:rgba(15,16,20,.72);color:#fff;font-size:22px;cursor:pointer}
.media{position:relative;overflow:hidden;background:var(--nero2);border:1px solid var(--bordo)}
.media video,.media img{width:100%;height:100%;object-fit:cover;display:block}
.irAnim{display:flex;flex-direction:column;padding:14px 14px 10px}
.irAnim svg{flex:1 1 auto;width:100%;min-height:0;overflow:visible}
.irAnimTesta{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:6px}
.irAnimEt{display:block;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--grigio)}
.irAnimVal{display:block;font-size:30px;line-height:1.1;color:var(--bianco);font-variant-numeric:tabular-nums}
.irAnimDelta{font-size:12.5px;font-weight:700;color:var(--verde);background:var(--verdeSoft);border-radius:3px;padding:4px 8px;white-space:nowrap;
  opacity:0;transform:translateY(4px);transition:opacity .4s,transform .4s}
.irAnimDelta[data-on="1"]{opacity:1;transform:none}
.irAnimTrofeo{display:inline-block;margin-left:8px;font-size:.9em;opacity:0;transform:scale(.3) rotate(-20deg);transition:opacity .25s,transform .45s cubic-bezier(.3,1.8,.5,1)}
.irAnimTrofeo[data-on="1"]{opacity:1;transform:none}
.irAnimGriglia{stroke:var(--bordoTenue);stroke-width:1}
.irAnimLinea{fill:none;stroke:var(--verde);stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round}
.irAnimMarca{stroke:var(--viola);stroke-width:1.5;stroke-dasharray:4 4;opacity:.35;transition:opacity .3s}
.irAnimMarca[data-on="1"]{opacity:1}
.irAnimMarcaEt{position:absolute;top:66px;transform:translateX(6px);font-size:11px;font-weight:700;color:var(--viola);white-space:nowrap;
  opacity:.45;transition:opacity .3s}
.irAnimMarcaEt[data-on="1"]{opacity:1}
.irAnimPiede{display:flex;justify-content:space-between;font-size:11px;color:var(--grigio2);margin-top:6px}
.irAnimEsempio{text-transform:uppercase;letter-spacing:.08em;font-size:10px;color:var(--grigio)}
.liveAnim{display:flex;flex-direction:column;padding:8px 10px 7px;gap:6px;background:#121418}
.liveTesta{display:flex;align-items:center;gap:8px;font-size:11px;color:var(--grigio);white-space:nowrap}
.livePunto{display:inline-flex;align-items:center;gap:5px;font-weight:700;letter-spacing:.08em;color:var(--distr2)}
.livePunto::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--distr);animation:livePulsa 1.4s ease-in-out infinite}
@keyframes livePulsa{50%{opacity:.25}}
.liveTempo{color:var(--bianco);font-variant-numeric:tabular-nums}
.liveDelta{margin-left:auto;font-weight:700;font-variant-numeric:tabular-nums;color:var(--ambra);background:var(--ambraSoft);border-radius:3px;padding:2px 6px}
.liveOnboard{position:relative;flex:1.45 1 0;min-height:0;border-radius:3px;overflow:hidden;background:#1d2433}
.liveOnboard canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.liveMappa{position:absolute;left:6px;top:6px;width:21%;aspect-ratio:1;background:rgba(10,12,15,.55);border-radius:4px;padding:3px}
.liveMappa svg{width:100%;height:100%;display:block}
.liveCam{position:absolute;right:6px;top:6px;width:22%;aspect-ratio:4/3;background:linear-gradient(160deg,#2c3340,#161a20);border:1px solid rgba(255,255,255,.14);border-radius:4px;overflow:hidden}
.liveCam svg{position:absolute;inset:0;width:100%;height:100%}
.liveCam span{position:absolute;left:4px;bottom:2px;font-size:9px;font-weight:700;color:#fff;text-shadow:0 1px 2px #000}
.liveCam[data-on="1"]{border-color:var(--verde);box-shadow:0 0 0 1px var(--verde)}
.liveOnde{position:absolute;right:4px;bottom:4px;display:flex;gap:1.5px;align-items:flex-end;height:9px}
.liveOnde i{width:2px;height:30%;background:var(--verde);border-radius:1px}
.liveCam[data-on="1"] .liveOnde i{animation:liveOnda .5s ease-in-out infinite alternate}
.liveCam[data-on="1"] .liveOnde i:nth-child(2){animation-delay:.15s}
.liveCam[data-on="1"] .liveOnde i:nth-child(3){animation-delay:.3s}
@keyframes liveOnda{to{height:100%}}
.liveSott{position:absolute;left:50%;top:6px;transform:translate(-50%,-4px);width:max-content;max-width:49%;text-align:center;background:rgba(8,9,12,.8);border-radius:3px;padding:3px 7px;font-size:clamp(9.5px,1.6vw,12px);line-height:1.3;color:#fff;text-wrap:balance;
  opacity:0;transition:opacity .35s,transform .35s}
.liveSott[data-on="1"]{opacity:1;transform:translate(-50%,0)}
.liveSott b{color:var(--viola);margin-right:4px}
.liveTele{position:relative;flex:1 1 0;min-height:0;background:var(--nero);border:1px solid var(--bordoTenue);border-radius:3px;overflow:hidden}
.liveTele svg{position:absolute;inset:0;width:100%;height:100%}
.liveTeleEt{position:absolute;left:4px;background:rgba(24,27,32,.85);padding:1px 3px;border-radius:2px;font-size:9px;letter-spacing:.08em;text-transform:uppercase;color:var(--grigio2);z-index:1;line-height:1}
.liveRif{fill:none;stroke:var(--viola);stroke-width:1.3;stroke-dasharray:3 3;opacity:.85}
.liveVel{fill:none;stroke:var(--bianco);stroke-width:1.8;stroke-linejoin:round}
.liveGas{fill:none;stroke:var(--verde);stroke-width:1.8;stroke-linejoin:round}
.liveFreno{fill:none;stroke:var(--distr);stroke-width:1.8;stroke-linejoin:round}
.liveCursore{stroke:var(--bianco);stroke-width:1;opacity:.45}
.liveSep{stroke:var(--bordoTenue);stroke-width:1}
.livePiede{display:flex;align-items:center;gap:12px;font-size:10.5px;color:var(--grigio2)}
.liveLeg{display:inline-flex;align-items:center;gap:5px}
.liveLeg i{display:inline-block;width:14px;height:0;border-top:2px solid var(--bianco)}
.liveLeg i.rif{border-top:2px dashed var(--viola)}
.livePiede .irAnimEsempio{margin-left:auto}

/* ---- home ----
   Il momento forte e' uno solo: la torre dei tempi nell'hero, coach
   ordinati per iR guadagnato dagli allievi, con un'unica entrata delle
   righe al caricamento. Tutto il resto della pagina resta in grafite. */
.hero{padding:56px 0 64px;border-bottom:1px solid var(--bordo)}
@media(min-width:900px){.hero{padding:88px 0 96px}}
.herogrid{display:grid;gap:44px;grid-template-columns:1fr;align-items:start}
@media(min-width:960px){.herogrid{grid-template-columns:1.05fr .95fr;gap:64px}}
.lead{color:var(--grigio);font-size:18px;line-height:1.55;margin:22px 0 30px;max-width:46ch}
.ctas{display:flex;flex-direction:column;gap:10px}
@media(min-width:640px){.ctas{flex-direction:row;flex-wrap:wrap}}
.plat{display:inline-flex;align-items:center;gap:9px;border:1px solid var(--bordo);background:var(--nero2);
  padding:7px 12px;font-size:12.5px;color:var(--grigio);margin-bottom:24px;border-radius:3px}
.plat i{width:7px;height:7px;border-radius:50%;background:var(--verde);display:inline-block}
.platLogoStandalone{height:30px;width:auto;display:block;margin-bottom:28px;opacity:.9}

/* torre dei tempi: usata in home e, in forma piena, nella ricerca coach */
.torre{background:var(--nero2);border:1px solid var(--bordo);border-radius:4px;overflow:hidden}
.torreTesta{display:flex;justify-content:space-between;gap:12px;align-items:baseline;padding:12px 16px;
  border-bottom:1px solid var(--bordo);font-size:13px;color:var(--grigio)}
.torreTesta b{color:var(--bianco);font-weight:700}
.torreRiga{display:grid;grid-template-columns:22px auto minmax(0,1fr) auto auto;align-items:center;gap:12px;
  padding:0 16px;min-height:54px;border-bottom:1px solid var(--bordoTenue);width:100%;
  background:none;border-left:0;border-right:0;border-top:0;color:inherit;font:inherit;text-align:left}
.torreRiga:last-child{border-bottom:0}
.torreRiga[data-primo="1"]{background:var(--nero3);box-shadow:inset 3px 0 0 var(--viola)}
.torrePos{font-weight:800;color:var(--grigio2);font-size:16px;font-variation-settings:"wdth" 75;font-variant-numeric:tabular-nums}
.torreNome{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.torreNome small{display:block;font-weight:400;color:var(--grigio2);font-size:12.5px;line-height:1.3;
  overflow:hidden;text-overflow:ellipsis}
.torreDelta{font-weight:800;font-size:19px;font-variation-settings:"wdth" 88;font-variant-numeric:tabular-nums;
  text-align:right;color:var(--verde)}
.torreRiga[data-primo="1"] .torreDelta{color:var(--viola)}
.torreGg{color:var(--grigio2);font-size:13px;text-align:right;font-variant-numeric:tabular-nums;min-width:44px}
@media(max-width:520px){.torreRiga{grid-template-columns:18px auto minmax(0,1fr) auto;gap:10px}.torreGg{display:none}}
@media(prefers-reduced-motion:no-preference){
  .torre[data-entra="1"] .torreRiga{animation:torreEntra .55s cubic-bezier(.2,.7,.2,1) both}
  .torre[data-entra="1"] .torreRiga:nth-child(3){animation-delay:.07s}
  .torre[data-entra="1"] .torreRiga:nth-child(4){animation-delay:.14s}
  .torre[data-entra="1"] .torreRiga:nth-child(5){animation-delay:.21s}
  .torre[data-entra="1"] .torreRiga:nth-child(6){animation-delay:.28s}
  @keyframes torreEntra{from{opacity:0;transform:translateX(-16px)}}
}
.torreNota{font-size:12.5px;color:var(--grigio2);margin-top:12px;line-height:1.5}

.band{border-bottom:1px solid var(--bordo)}
.bandin{display:grid;grid-template-columns:repeat(2,1fr)}
@media(min-width:760px){.bandin{grid-template-columns:repeat(4,1fr)}}
.bcell{padding:24px 16px;border-right:1px solid var(--bordoTenue)}
.bcell:nth-child(odd){padding-left:0}
.bcell:nth-child(even){border-right:0}
@media(min-width:760px){.bcell,.bcell:nth-child(even){padding-left:18px;border-right:1px solid var(--bordoTenue)}
  .bcell:first-child{padding-left:0}.bcell:last-child{border-right:0}}
.bcell b{display:block;font-size:32px;font-weight:800;letter-spacing:-.02em;font-variation-settings:"wdth" 88;
  font-variant-numeric:tabular-nums;line-height:1.1}
.bcell span{font-size:13.5px;color:var(--grigio2);margin-top:4px;display:block}

.sez{padding:80px 0;border-bottom:1px solid var(--bordo)}
.sezhead{max-width:58ch;margin-bottom:40px}
.p{color:var(--grigio);font-size:16.5px;line-height:1.6;margin-top:14px}

/* come funziona: i tre passaggi sono davvero una sequenza, quindi si
   numerano; stanno su tre colonne con il media sopra */
.passi{display:grid;gap:40px;grid-template-columns:1fr}
@media(min-width:880px){.passi{grid-template-columns:repeat(3,1fr);gap:28px}}
.passo{border-top:2px solid var(--bordoForte);padding-top:16px}
.passo .num{font-size:15px;font-weight:800;color:var(--grigio2);font-variation-settings:"wdth" 80;margin-bottom:14px}
.passo h3{font-size:21px;margin:18px 0 8px;font-variation-settings:"wdth" 115}
.passo p{color:var(--grigio);font-size:15px;line-height:1.6;margin:0}

.duo{display:grid;gap:40px;grid-template-columns:1fr;align-items:center}
@media(min-width:900px){.duo{grid-template-columns:1fr 1fr;gap:64px}}
.metric{border:1px solid var(--bordo);background:var(--nero2);padding:24px}
.metric .big{font-size:64px;font-weight:800;letter-spacing:-.03em;line-height:1;font-variation-settings:"wdth" 85;
  font-variant-numeric:tabular-nums}
.metric .sm{font-size:13.5px;color:var(--grigio2);margin-top:10px}
.metricCurva{margin-top:22px;border-top:1px solid var(--bordoTenue);padding-top:16px}
.metricCurva svg{display:block;width:100%;height:auto}
.check{list-style:none;padding:0;margin:22px 0 0}
.check li{position:relative;padding:12px 0 12px 22px;color:var(--grigio);font-size:15px;line-height:1.55;
  border-top:1px solid var(--bordoTenue)}
.check li::before{content:"";position:absolute;left:0;top:20px;width:8px;height:8px;background:var(--verde);border-radius:1px}
.comeScegli .check{margin-top:10px}
.comeScegli .check li:last-child{border-bottom:0}

.due{display:grid;gap:16px;grid-template-columns:1fr}
@media(min-width:760px){.due{grid-template-columns:1fr 1fr}}
.porta{border:1px solid var(--bordo);background:var(--nero2);padding:28px;display:flex;flex-direction:column;align-items:flex-start}
.porta h3{font-size:24px;margin-bottom:12px}
.porta p{color:var(--grigio);font-size:15px;line-height:1.6;flex:1;margin:0 0 22px}

.faq{border-top:1px solid var(--bordo);max-width:760px}
.faq details{border-bottom:1px solid var(--bordoTenue);padding:18px 0}
.faq summary{cursor:pointer;font-weight:700;font-size:17px;list-style:none;display:flex;justify-content:space-between;gap:16px}
.faq summary::-webkit-details-marker{display:none}
.faq summary::after{content:"+";color:var(--grigio);font-weight:500}
.faq details[open] summary::after{content:"−"}
.faq summary:focus-visible{outline:2px solid var(--viola);outline-offset:4px}
.faq p{color:var(--grigio);font-size:15px;line-height:1.65;margin:12px 0 0;max-width:64ch}

.foot{padding:44px 0 60px;color:var(--grigio2);font-size:13px;line-height:1.7}
.footgrid{display:flex;flex-wrap:wrap;gap:28px;justify-content:space-between;align-items:flex-start}

/* ---- login ---- */
.auth{min-height:calc(100vh - 62px);display:flex;align-items:center;justify-content:center;padding:40px 20px}
.authbox{width:100%;max-width:420px;border:1px solid var(--bordo);background:var(--nero2);padding:28px}
.tabs{display:grid;grid-template-columns:1fr 1fr;gap:0;border:1px solid var(--bordoForte);margin:20px 0 22px}
.tabs button{background:transparent;border:0;padding:12px;cursor:pointer;color:var(--grigio);
  font-family:var(--fT);font-weight:600;font-size:14px}
.tabs button[data-on="1"][data-r="pilota"]{background:var(--blu);color:var(--suPieno)}
.tabs button[data-on="1"][data-r="coach"]{background:var(--rosso);color:var(--suMarchio)}
.campo{margin-bottom:14px}
/* diretto, non discendente: senza, questa regola scavalcava anche le label
   dei checkbox dentro un .checkgrid annidato in un .campo (font monospace
   piu' largo del previsto, mai emerso finche' il testo dei checkbox non e'
   stato abbastanza lungo da sforare il contenitore) */
.campo > label{display:block;font-family:var(--fT);font-size:14px;font-weight:600;color:var(--grigio2);margin-bottom:6px}
/* :not(checkbox/radio) — stessa famiglia di bug della regola sopra, mai
   corretta insieme ad essa: senza l'esclusione, questa regola raggiungeva
   anche i checkbox di un .checkgrid annidato in un .campo (Scheda Pilota,
   Candidatura) e li stirava a width:100% del proprio contenitore — una
   casella diventa una barra larga quanto la riga, con l'etichetta spinta
   di lato: esattamente il bug "casella a un estremo, etichetta all'altro,
   vuoto in mezzo" segnalato. Qui si corregge alla radice, non sulle singole
   schermate dove si è visto: vale per ogni .campo, presente e futuro. */
.campo input:not([type="checkbox"]):not([type="radio"]){width:100%;background:var(--nero);border:1px solid var(--bordoForte);color:var(--bianco);
  padding:11px 12px;font-family:var(--fT);font-size:14px;border-radius:2px}
.campo input:focus{outline:none;border-color:var(--grigio)}
/* Safari su iPhone dà ai campi data una larghezza propria che sborda dal riquadro */
.campo input[type="date"]{-webkit-appearance:none;appearance:none;min-width:0;max-width:100%;box-sizing:border-box;min-height:44px}
.campo input[type="date"]::-webkit-date-and-time-value{text-align:left}
.campo select,.campo textarea{width:100%;background:var(--nero);border:1px solid var(--bordoForte);color:var(--bianco);
  padding:11px 12px;font-family:var(--fT);font-size:14px;border-radius:2px}
.campo textarea{resize:vertical;min-height:88px;line-height:1.5}
.campo select:focus,.campo textarea:focus{outline:none;border-color:var(--grigio)}
/* riga opzione con checkbox (componente OpzioneCheck, riusato ovunque serva
   una lista di caselle): sempre una singola riga flex, casella a sinistra
   a dimensione fissa (flex:0 0 auto, non si stira mai), etichetta in uno
   <span> a destra che invece puo' SEMPRE restringersi e andare a capo
   (flex:1 1 auto + min-width:0) invece di tagliarsi o spingere la casella
   fuori dal contenitore — questa e' la regola, non una correzione per
   schermata: cambia qui e vale per fasce orarie, obiettivi e ogni lista
   analoga scritta in futuro. */
.checkgrid{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}
.checkgrid label{display:flex;align-items:center;gap:10px;flex-shrink:0;white-space:nowrap;
  border:1px solid var(--bordo);padding:8px 12px;font-size:13px;cursor:pointer;border-radius:2px;color:var(--grigio);
  transition:transform .12s ease}
.checkgrid label:has(input:checked){border-color:var(--blu2);color:var(--blu2);background:var(--bluSoft);transform:scale(1.02)}
@media(prefers-reduced-motion:reduce){.checkgrid label{transition:none}}
.checkgrid input{accent-color:var(--blu2);flex:0 0 auto}
/* white-space non va ripetuto qui: e' una proprieta' ereditata, segue
   sempre quella della <label> (nowrap sui chip da desktop, normal sotto
   i 640px) — basta cambiarla in un solo punto, vedi media query sotto */
.checkgrid label>span{flex:1 1 auto;min-width:0}
.hintbox{border-left:2px solid var(--bordo);padding-left:12px;margin-top:18px;color:var(--grigio2);font-size:12.5px;line-height:1.6}

/* ---- app ---- */
.appbar{border-bottom:1px solid var(--bordo);background:var(--nero2)}
.appbarin{display:flex;align-items:center;gap:4px;height:50px;overflow-x:auto}
/* flex:none e' necessario, non cosmetico: con nove schede (l'area coach)
   i bottoni flex si restringono sotto il proprio contenuto e le etichette
   si sovrappongono l'una sull'altra. Con flex:none conservano la loro
   larghezza e la barra scorre in orizzontale, come gia' previsto da
   overflow-x:auto qui sopra. */
.appbarin button{background:none;border:0;border-bottom:2px solid transparent;color:var(--grigio);
  padding:14px 12px;cursor:pointer;font-family:var(--fT);font-weight:600;font-size:14px;
  white-space:nowrap;flex:none}
/* la scheda attiva si segnala col bianco pieno, non col rosso di marca:
   "dove sono" è uno stato dell'interfaccia, non un momento di marchio —
   tenerli separati evita che il rosso perda significato a forza di
   comparire ovunque */
.appbarin button[data-on="1"]{color:var(--bianco);border-bottom-color:var(--bianco)}
.appbarin .esci{margin-left:auto;color:var(--grigio2);font-size:13px;font-weight:500;
  white-space:nowrap;flex:none}
/* "Scheda Pilota" prende lo spazio a destra lasciato libero dall'identita',
   ora spostata nell'header (punto 1) */
.appbarin .schedaTab{margin-left:auto}

.filtri{border:1px solid var(--bordo);background:var(--nero2);margin:22px 0}
.fhead{padding:10px 14px;border-bottom:1px solid var(--bordo);font-family:var(--fT);
  font-size:14px;font-weight:600;color:var(--grigio2);display:flex;justify-content:space-between}
.frow{display:flex;align-items:center;gap:12px;padding:11px 14px;border-bottom:1px solid var(--bordo)}
.frow:last-child{border-bottom:0}
.frow.hi{background:var(--bluSoft)}
.frow > label{font-family:var(--fT);font-size:14px;font-weight:600;color:var(--grigio2);width:132px;flex:none}
.frow.hi > label{color:var(--blu2)}
/* stessa esclusione di .campo input, stessa ragione: il filtro "Obiettivo"
   nella Cerca annida un .checkgrid dentro un .frow, e senza :not(...) questa
   regola dava flex:1 anche ai suoi checkbox, stirandoli a riempire l'intera
   riga (il caso piu' vistoso del bug: la casella diventava un rettangolo
   largo quanto tutta la riga, il testo spinto ai margini). */
.frow select,.frow input:not([type="checkbox"]):not([type="radio"]){flex:1;min-width:0;background:var(--nero);color:var(--bianco);border:1px solid var(--bordoForte);
  padding:8px 10px;font-family:var(--fT);font-size:13px;border-radius:2px}
.frow input::placeholder{color:var(--grigio2)}

/* ---- fix layout mobile: niente contenitori piu' larghi del viewport ----
   Sotto ai 640px le righe dei filtri (etichetta | controllo) si impilano,
   la barra "Tema"/Esci va a capo su riga propria invece di affollare
   l'header, e i controlli toccabili salgono a un'altezza comoda al dito. */
@media(max-width:640px){
  .navcta{flex-basis:100%}
  .frow{flex-direction:column;align-items:stretch;gap:6px}
  .frow > label{width:auto}
  .frow select,.frow input,.temaSelect{min-height:44px}
  /* una casella per riga, a piena larghezza: niente colonne affiancate che
     possano stringersi fino a sovrapporsi. white-space torna a "normal"
     cosi' un'etichetta lunga va a capo dentro la sua riga invece di
     spingere il bordo della casella fuori dal viewport */
  .checkgrid{flex-direction:column}
  .checkgrid label{min-height:44px;padding:10px 14px;width:100%;white-space:normal;flex-shrink:1}
  /* lingue del coach: nomi corti, due colonne bastano e la lista resta corta */
  .checkgrid.checkDue{display:grid;grid-template-columns:1fr 1fr}
  .checkgrid.checkDue label{width:auto;min-width:0}
  .b{min-height:44px;display:inline-flex;align-items:center;justify-content:center}
  .emailBanner{position:static;top:auto}
}

.lista{display:grid;gap:14px;grid-template-columns:1fr;margin:20px 0 40px}
@media(min-width:780px){.lista{grid-template-columns:1fr 1fr}}
/* la card-coach è una decisione da prendere, non una riga informativa: un
   bordo un filo più presente di .blocco (usato per riepiloghi, non per
   scegliere) basta a farla pesare di più, senza ricorrere a ombre o raggi
   diversi — la stessa griglia piatta, solo un contorno più netto dove
   davvero si clicca per decidere */
.cc{border:1px solid var(--grigio2);background:var(--nero2);padding:18px;text-align:left;cursor:pointer;
  color:inherit;font:inherit;width:100%;transition:border-color .16s,transform .16s}
.cc:hover{border-color:var(--grigio);transform:translateY(-2px)}
.cc:focus-visible{outline:2px solid var(--blu2);outline-offset:2px}
.cctop{display:flex;gap:12px;align-items:center}
.ccnome{font-family:var(--fT);font-weight:700;font-size:18px}
.ccsub{font-family:var(--fT);font-size:11.5px;color:var(--grigio2)}
.ccLingue{display:block}
.ccLingue b{font-weight:600;color:var(--grigio)}
.schedaNome .schedaLingue{margin-top:4px}
.ccmetr{display:flex;align-items:flex-end;gap:14px;margin-top:16px}
.ccbig{font-family:var(--fT);font-weight:800;font-size:30px;color:var(--blu2);letter-spacing:-.02em;line-height:1}
.ccsm{font-family:var(--fT);font-size:11px;color:var(--grigio2);line-height:1.5}
.fit{margin-top:14px;border:1px solid var(--blu2);background:var(--bluSoft);padding:9px 11px;font-size:13px}
.fit b{color:var(--blu2)}
.fit.no{border-color:var(--bordo);background:var(--nero);color:var(--grigio2)}
.stato{display:inline-flex;align-items:center;font-family:var(--fT);font-size:10.5px;
  letter-spacing:.1em;text-transform:none;padding:4px 9px;border:1px solid transparent;border-radius:2px}
.stato-consigliato{background:var(--verde);color:var(--suStato)}
.stato-neutro{background:var(--oro);color:var(--suStato)}
.stato-avviso{background:var(--ambra);color:var(--suStato)}
/* La triade non puo' dipendere dal solo colore: chi non distingue verde e
   rosso deve poterli separare comunque. L'etichetta c'era gia' (Consigliato
   / Neutro / Avviso); qui si aggiunge una FORMA disegnata con i bordi —
   cerchio, quadrato, triangolo — invece di un carattere, cosi' non finisce
   letta ad alta voce dai lettori di schermo, che leggono gia' l'etichetta. */
.stato::before{content:"";display:inline-block;width:8px;height:8px;margin-right:7px;
  background:currentColor;flex:none}
.stato-consigliato::before{border-radius:50%}
.stato-neutro::before{border-radius:1px}
.stato-avviso::before{width:0;height:0;background:none;
  border-left:5px solid transparent;border-right:5px solid transparent;
  border-bottom:9px solid currentColor;border-radius:0}

.notaBox{border:1px solid var(--bordo);background:var(--nero2);padding:14px 16px;margin-top:10px;font-size:13px;line-height:1.6}
.notaBox b{color:var(--bianco)}
.notaBox.ambra{border-color:var(--ambra);background:var(--ambraSoft)}
.notaBox.ambra b{color:var(--ambra)}
.notaBox.rossa{border-color:var(--rosso2);background:var(--rossoSoft)}
.notaBox.rossa b{color:var(--rosso2)}
.notaBox.distr{border-color:var(--distr);background:var(--distrSoft)}
.notaBox.distr b{color:var(--distr2)}
.altList{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.altList button{background:var(--nero);border:1px solid var(--bordoForte);color:var(--bianco);
  font-family:var(--fT);font-size:11.5px;padding:6px 10px;cursor:pointer;border-radius:2px}
.altList button:hover{border-color:var(--blu2);color:var(--blu2)}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px}
.multiVet{position:relative}
.multiVetCampo{width:100%;display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:44px;padding:10px 14px;text-align:left;
  background:var(--nero);color:var(--bianco);border:1px solid var(--bordoForte);border-radius:3px;font:inherit;font-size:16px;cursor:pointer}
.multiVetCampo[aria-expanded="true"]{border-color:var(--viola)}
.multiVetPannello{margin-top:6px;padding:10px;background:var(--nero2);border:1px solid var(--bordoForte);border-radius:4px}
.multiVetPannello input[type=search]{width:100%;font-size:16px;margin-bottom:8px}
.multiVetLista{max-height:min(60vh,420px);overflow-y:auto;-webkit-overflow-scrolling:touch;padding-right:4px}
.multiVetGruppo{padding-bottom:6px;border-bottom:1px solid var(--bordoTenue);margin-bottom:6px}
.multiVetTesta{width:100%;display:flex;justify-content:space-between;align-items:center;min-height:40px;padding:4px 0;background:none;border:0;
  color:var(--bianco);font:inherit;font-weight:700;font-size:13px;letter-spacing:.04em;text-transform:uppercase;cursor:pointer}
.multiVetTesta .nn{font-weight:400;text-transform:none;letter-spacing:0;color:var(--viola)}
button.chip{cursor:pointer;background:none;color:inherit}
.chip{font-family:var(--fT);font-size:10.5px;letter-spacing:.06em;border:1px solid var(--bordo);
  color:var(--grigio2);padding:4px 8px}
.chip.p{border-color:var(--rosso2);color:var(--rosso2)}
.specbox{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.specbox-item{border:1px solid var(--bordo);background:var(--nero3);color:var(--bianco);
  padding:8px 12px;font-size:12.5px;font-weight:600;border-radius:3px}
.ccfoot{display:flex;justify-content:space-between;align-items:center;margin-top:16px;padding-top:14px;border-top:1px solid var(--bordo)}
.prezzo{font-family:var(--fT);font-weight:700;font-size:20px}
.prezzo.lg{font-size:32px}
.prezzo small{color:var(--grigio2);font-weight:500;font-size:12px}

/* ---- slider prezzo a due cursori ---- */
.rangewrap{position:relative;height:30px;margin-top:6px}
.rangetrack{position:absolute;top:13px;left:0;right:0;height:4px;background:var(--bordo);border-radius:2px}
.rangefill{position:absolute;top:13px;height:4px;background:var(--blu2);border-radius:2px}
.rangewrap input[type="range"]{position:absolute;top:11px;left:0;width:100%;margin:0;background:transparent;
  -webkit-appearance:none;appearance:none;pointer-events:none}
.rangewrap input[type="range"]::-webkit-slider-runnable-track{height:8px;background:transparent}
.rangewrap input[type="range"]::-moz-range-track{height:8px;background:transparent;border:none}
.rangewrap input[type="range"]::-webkit-slider-thumb{-webkit-appearance:none;pointer-events:auto;
  width:18px;height:18px;border-radius:50%;background:var(--blu2);border:2px solid var(--nero);
  cursor:pointer;margin-top:-5px}
.rangewrap input[type="range"]::-moz-range-thumb{pointer-events:auto;width:18px;height:18px;border-radius:50%;
  background:var(--blu2);border:2px solid var(--nero);cursor:pointer}

.blocco{border:1px solid var(--bordo);background:var(--nero2);padding:18px}
.pagTesta{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.pagTesta b{font-size:17px}
.pagStato{display:inline-flex;align-items:center;font-size:13px;font-weight:700;padding:4px 10px;border-radius:999px}
.pagStato.da{background:rgba(242,200,75,.11);color:var(--ambra)}
.pagStato.ver{background:rgba(176,139,255,.12);color:var(--viola)}
.pagStato.ok{background:rgba(76,201,138,.12);color:var(--verde)}
.pagVoci{display:grid;gap:10px;margin:12px 0 4px;padding:0;list-style:none}
.pagVoci li{display:flex;gap:10px;align-items:flex-start;color:var(--grigio);font-size:15px}
.pagVoci li b{color:var(--bianco);font-weight:600}
.pagIco{flex:none;width:22px;height:22px;border-radius:50%;background:rgba(176,139,255,.12);color:var(--viola);display:grid;place-items:center;font-size:12px;font-weight:800}
.pagModulo{margin-top:12px;min-height:0}
.pagLucchetto{font-size:13px;color:var(--grigio2);margin:14px 0 0}
.riga{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--bordoTenue);font-size:14px;align-items:baseline}
.riga:last-child{border-bottom:0}
.riga .nn{font-family:var(--fT);font-size:11px;color:var(--grigio2)}
.stit{font-family:var(--fT);font-size:15px;font-weight:600;color:var(--grigio2);
  border-bottom:1px solid var(--bordo);padding-bottom:8px;margin:32px 0 14px;
  display:flex;justify-content:space-between;gap:10px}
.nota{font-size:12.5px;color:var(--grigio2);line-height:1.6;margin-top:12px}
.indietro{background:none;border:0;color:var(--grigio2);cursor:pointer;font-size:13px;padding:18px 0 6px;font-family:var(--fT)}
.slotchip{border:1px solid var(--bordoForte);background:var(--nero);color:var(--bianco);padding:11px;
  cursor:pointer;font-family:var(--fT);font-size:13px;border-radius:2px}
.slotchip[data-on="1"]{border-color:var(--blu2);background:var(--bluSoft);color:var(--blu2)}
.slotgrid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:16px}
.ok{border:1px solid var(--blu);background:var(--bluSoft);padding:20px;margin:22px 0}
.avviso{border:1px solid var(--rosso2);background:var(--rossoSoft);padding:14px;font-size:13.5px;line-height:1.55;margin-bottom:16px}
.kpigrid{display:grid;gap:14px;grid-template-columns:1fr}
@media(min-width:620px){.kpigrid{grid-template-columns:1fr 1fr}}
.kbox{border:1px solid var(--bordo);background:var(--nero2);padding:18px}
.klab{font-family:var(--fT);font-size:13.5px;font-weight:600;color:var(--grigio2)}
.kval{font-family:var(--fT);font-weight:800;font-size:32px;margin-top:8px;letter-spacing:-.02em}
.apri{background:none;border:0;color:var(--blu2);cursor:pointer;font-family:var(--fT);font-size:12px;padding:10px 0;text-align:left}
.regole{border-left:2px solid var(--bordo);padding-left:14px;margin:4px 0 0}
.regole li{font-size:12.5px;color:var(--grigio2);line-height:1.55;margin-bottom:8px}
.recens{border-left:2px solid var(--bordo);padding-left:14px;margin-bottom:16px}
.recens p{font-size:14px;line-height:1.6;margin:7px 0}
.recmeta{display:flex;gap:12px;flex-wrap:wrap;font-family:var(--fT);font-size:11.5px;color:var(--grigio2)}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:8px;vertical-align:middle}
.orebar{height:8px;background:var(--bordo);border-radius:4px;overflow:hidden;margin-top:14px}
/* display:block: nel contatore fiscale il riempimento era un <i>, quindi un
   elemento inline, e larghezza/altezza venivano ignorate — barra sempre
   vuota. Sullo scuro non si notava, sul chiaro salta all'occhio */
.orebarfill{display:block;height:100%;background:var(--blu2)}

/* ---- pacchetti ore: auto-fit si impila da solo sotto un certo spazio,
   niente media query dedicata da mantenere in giro ---- */
.offerteGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:14px}
.offertaCard{border:1px solid var(--bordo);background:var(--nero);padding:14px;text-align:center}
.lockbox{border:1px dashed var(--bordo);background:var(--nero2);padding:22px}

/* ---- calendario di allocazione: griglia settimanale (largo) + agenda a
   giorno singolo (mobile) sullo stesso stato — vedi CalendarioAllocazione.
   Di default la griglia e' visibile e l'agenda no; sotto i 640px si scambia,
   stessa logica di visibilita' gia' usata per .navlinks/.checkgrid altrove. */
.calNav{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:14px 0}
.calNav .b{min-height:44px}
.calNavLabel{font-family:var(--fT);font-size:11.5px;color:var(--grigio2);text-align:center}
.calGridWrap{overflow-x:auto;margin:14px 0}
.calGrid{display:grid;grid-template-columns:60px repeat(7,minmax(64px,1fr));gap:1px;
  background:var(--bordo);border:1px solid var(--bordo);min-width:560px}
.calGridHeadCell{background:var(--nero2);padding:8px 4px;text-align:center;
  font-family:var(--fT);font-size:10px;letter-spacing:.08em;color:var(--grigio2)}
.calGridHeadCell b{display:block;color:var(--bianco);font-size:15px;font-family:var(--fT);font-weight:700}
.calGridOra{background:var(--nero2);color:var(--grigio2);font-family:var(--fT);
  font-size:10px;padding:6px 6px;display:flex;align-items:center;justify-content:flex-end}
.calCell{background:var(--nero);border:0;color:var(--bianco);min-height:34px;cursor:pointer;
  font-family:var(--fT);font-size:10px;padding:2px;text-align:center}
.calCell small{display:block;opacity:.7;font-size:8.5px}
.calCell[data-stato="libero"]:hover{background:var(--nero3)}
/* movimento che risponde a un'azione, non decorativo: selezionare uno slot
   lo fa "scattare" leggermente — mostra che qualcosa È cambiato, non solo
   che è cambiato un colore. Solo transform, e riparte ogni volta che lo
   stato torna "selezionato" (anche per lo stesso slot, se lo riselezioni) */
.calCell[data-stato="selezionato"]{background:var(--bluSoft);color:var(--blu2);font-weight:700;animation:scattaSelezione .16s ease-out}
.calCell[data-stato="occupato"]{background:var(--nero2);color:var(--grigio2);cursor:not-allowed}
.calCell[data-stato="non-disponibile"]{background:var(--nero2);color:var(--grigio2);opacity:.32;cursor:not-allowed}
.calCell[data-stato="passato"]{background:var(--nero2);color:var(--grigio2);opacity:.22;cursor:not-allowed}
.calAgenda{display:none}
.calAgendaRow{width:100%;min-height:44px;display:flex;justify-content:space-between;align-items:center;
  gap:10px;padding:10px 14px;border:1px solid var(--bordo);background:var(--nero2);color:var(--bianco);
  margin-bottom:6px;font-family:var(--fT);font-size:12.5px;text-align:left;cursor:pointer}
.calAgendaRow[data-stato="selezionato"]{border-color:var(--blu2);background:var(--bluSoft);color:var(--blu2);animation:scattaSelezione .16s ease-out}
@keyframes scattaSelezione{from{transform:scale(.94)}to{transform:scale(1)}}
@media(prefers-reduced-motion:reduce){
  .calCell[data-stato="selezionato"],.calAgendaRow[data-stato="selezionato"]{animation:none}
}
.calAgendaRow[data-stato="occupato"],.calAgendaRow[data-stato="non-disponibile"],
.calAgendaRow[data-stato="passato"]{opacity:.5;cursor:not-allowed}
@media(max-width:640px){
  .calGridWrap{display:none}
  .calAgenda{display:block}
}
.azsess{font-family:var(--fT);font-size:11.5px;letter-spacing:.04em;
  border:1px solid var(--bordo);background:var(--nero);padding:6px 12px;cursor:pointer;border-radius:2px}
.azsess.sposta{color:var(--blu2)}
.azsess.sposta:hover{border-color:var(--blu2)}
.azsess.cancella{color:var(--distr2)}
.azsess.cancella:hover{border-color:var(--distr2)}
.azsess.avvia{color:var(--verde)}
.azsess.avvia:hover{border-color:var(--verde)}
.badge{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;
  padding:0 4px;margin-left:7px;border-radius:8px;background:var(--ambra);color:var(--suPieno);
  font-family:var(--fT);font-size:10px;font-weight:600;vertical-align:middle}
.chatBox{border:1px solid var(--bordo);background:var(--nero2);padding:16px;margin-top:20px;
  display:flex;flex-direction:column;gap:10px;max-height:60vh;overflow-y:auto}
.msg{max-width:78%;padding:9px 12px;border-radius:3px;font-size:14px;line-height:1.5}
.msg p{margin:0}
.msg .msgOra{display:flex;align-items:center;gap:8px;margin-top:5px;
  font-family:var(--fT);font-size:10px;opacity:.75}
.msg.loro{align-self:flex-start;background:var(--nero3);color:var(--bianco);border:1px solid var(--bordo)}
.msg.mio{align-self:flex-end;background:var(--blu);color:var(--suPieno)}
.msgAzione{background:none;border:0;padding:0;cursor:pointer;font-family:var(--fT);
  font-size:10px;text-decoration:underline;color:inherit;opacity:.9}
.msgAzione.fatta{text-decoration:none;cursor:default}
.chatInput{display:flex;gap:10px;margin-top:14px}
.chatInput input{flex:1;background:var(--nero);border:1px solid var(--bordo);color:var(--bianco);
  padding:11px 12px;font-family:var(--fT);font-size:14px;border-radius:2px}
.chatInput input:focus{outline:none;border-color:var(--grigio)}
.citarow{display:flex;justify-content:space-between;gap:12px;width:100%;text-align:left;
  background:none;border:0;color:inherit;font:inherit;cursor:pointer;padding:10px 0;
  border-bottom:1px solid var(--bordo)}
.citarow:last-child{border-bottom:0}
.stanzaVideo{aspect-ratio:16/9;border:1px dashed var(--bordo);background:var(--nero2);
  display:flex;align-items:center;justify-content:center;text-align:center;padding:24px}

/* ---- notifiche email (mock) e preferenze ---- */
.prefEmail{display:flex;align-items:flex-start;gap:9px;margin-top:16px;font-size:12.5px;
  color:var(--grigio2);line-height:1.5;cursor:pointer}
.prefEmail input{margin-top:3px;accent-color:var(--blu2);flex:none}
.emailBanner{position:sticky;top:62px;z-index:30;background:var(--blu);color:var(--suPieno)}
.erroreBox{position:relative;margin:12px 0;padding:12px 40px 12px 14px;border:1px solid var(--rosso);border-left-width:4px;border-radius:8px;background:color-mix(in srgb,var(--rosso) 10%,transparent);font-size:14px;line-height:1.45}
.erroreBox b{display:block;margin-bottom:2px}
.erroreBox ul{margin:6px 0 0 18px;font-size:13px}
.erroreBox .chiudiBanner{position:absolute;top:6px;right:8px}
.erroreFisso{position:sticky;top:62px;z-index:40}
.liveNota{font-size:12.5px;color:var(--grigio2)}
.chatLive{max-height:60vh;overflow-y:auto;display:flex;flex-direction:column;gap:10px}
.chatMsg{display:flex;flex-direction:column;align-items:flex-start;max-width:85%}
.chatMsg[data-mio="1"]{align-self:flex-end;align-items:flex-end}
.chatBolla{padding:9px 12px;border-radius:12px;background:var(--nero2);border:1px solid var(--bordo);white-space:pre-wrap;word-break:break-word;font-size:14.5px;line-height:1.45}
.chatMsg[data-mio="1"] .chatBolla{background:var(--blu);color:var(--suPieno);border-color:transparent}
.chatOra{font-size:11px;color:var(--grigio2);margin-top:3px}
.emailBannerin{display:flex;align-items:center;gap:12px;padding:10px 20px;font-size:13.5px}
.emailBannerin b{font-weight:700}
.emailBanner button{background:none;border:0;color:var(--suPieno);cursor:pointer;font:inherit}
.emailBanner .apriBanner{text-decoration:underline;font-weight:600;margin-left:auto}
.emailBanner .chiudiBanner{font-size:16px;opacity:.85;padding:0 2px}
.emailBanner .chiudiBanner:hover{opacity:1}

/* ---- provenienza nota: dal coach o salvata dalla chat (punto 4) ---- */
.origineTag{font-family:var(--fT);font-size:9.5px;letter-spacing:.08em;text-transform:none;
  border:1px solid var(--bordo);padding:2px 6px;border-radius:2px;color:var(--grigio2)}
.origineTag.coach{border-color:var(--blu2);color:var(--blu2)}

/* ---- iRating verificato/da verificare nell'identita' in header ---- */
.irTag{font-family:var(--fT);font-size:9.5px;letter-spacing:.06em;text-transform:none;
  color:var(--oro);border:1px solid var(--oro);padding:1px 6px;border-radius:2px;margin-left:7px}
.irTag.ok{color:var(--verde);border-color:var(--verde)}

/* ---- identita' pilota, spostata nell'header accanto al logo: e' anche la
   scorciatoia per la Scheda Pilota ---- */
.identita{background:none;border:0;color:var(--grigio);cursor:pointer;font-family:var(--fT);
  font-size:12.5px;padding:4px 0;text-align:left;white-space:nowrap}
.identita:hover{color:var(--bianco)}
.identita b{color:var(--bianco);font-weight:500}

/* ---- "con chi hai lavorato prima": impila su mobile, affianca da tablet in su (punto 3) ---- */
.storicoRiga{display:flex;flex-direction:column;gap:4px;padding:10px 0;
  border-bottom:1px solid var(--bordoTenue);font-size:14px}
.storicoRiga:last-child{border-bottom:0}
@media(min-width:640px){.storicoRiga{flex-direction:row;justify-content:space-between;align-items:baseline;gap:14px}}

/* ---- bersagli tap: 44px anche fuori dalla griglia dei filtri ----
   .campo (usato da Scheda Pilota, Candidatura e da tutta l'area coach) non
   era coperto dalla regola dei 44px, che valeva solo per .frow: su mobile i
   suoi input restavano a 40px. .opz e' la classe di OpzioneCheck, che prima
   era una <label> nuda: dentro .checkgrid la sua resa non cambia (quelle
   regole sono piu' specifiche), fuori diventa un bersaglio vero invece di
   una riga da 17px. */
.opz{display:flex;align-items:flex-start;gap:10px;min-height:44px;padding:7px 0;cursor:pointer;
  font-size:14px;line-height:1.5}
.opz > input{accent-color:var(--blu2);flex:none;margin-top:4px;width:18px;height:18px}
.opz > span{min-width:0}
@media(max-width:640px){
  .campo input:not([type="checkbox"]):not([type="radio"]),.campo select{min-height:44px}
}

/* ---- area coach --------------------------------------------------------
   Regola valida per tutte le viste qui sotto: mai una <table>. Le tabelle
   (compensi, allievi) sono la causa tipica di sfondamento orizzontale su
   mobile — qui una "riga" è una griglia che sotto i 760px torna a una
   colonna sola, con l'etichetta del campo (.et) accanto al valore. Sopra i
   760px l'etichetta sparisce e ricompare la riga di intestazione. */
.tab{margin-top:8px}
.tabTesta{display:none;font-family:var(--fT);font-size:11.5px;letter-spacing:.04em;
  color:var(--grigio2);padding-bottom:8px;border-bottom:1px solid var(--bordoTenue);gap:12px}
.tabRiga{display:grid;grid-template-columns:1fr;gap:3px 12px;padding:13px 0;border-bottom:1px solid var(--bordoTenue);
  font-size:14px;align-items:baseline;min-width:0}
.tabRiga:last-child{border-bottom:0}
.tabRiga > span{min-width:0;overflow-wrap:anywhere}
.tabRiga .et{display:inline;font-family:var(--fT);font-size:11px;font-style:normal;
  color:var(--grigio2);margin-right:8px}
button.tabRiga{width:100%;text-align:left;background:none;border-left:0;border-right:0;border-top:0;
  color:inherit;font:inherit;cursor:pointer;min-height:44px}
button.tabRiga:hover{background:var(--nero2)}
button.tabRiga:focus-visible{outline:2px solid var(--blu2);outline-offset:-2px}
@media(min-width:760px){
  .tabTesta{display:grid}
  .tabRiga .et{display:none}
  .tab3 .tabRiga,.tab3 .tabTesta{grid-template-columns:1.5fr 1fr 1.6fr}
  .tab4 .tabRiga,.tab4 .tabTesta{grid-template-columns:1.4fr 1fr 1fr 1.1fr}
}
/* riga con titolo a sinistra e dato a destra, che si impila su mobile
   invece di stringere il testo fino a spezzarlo */
.rigaTop{display:flex;gap:14px;justify-content:space-between;align-items:flex-start;flex-wrap:wrap}
.azioni{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}
.azioni .b{flex:0 1 auto}
.subnav{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0 4px}
.subnav button{background:var(--nero);border:1px solid var(--bordoForte);color:var(--grigio);cursor:pointer;
  font-family:var(--fT);font-size:13.5px;padding:10px 14px;min-height:44px;border-radius:2px}
.subnav button[data-on="1"]{border-color:var(--bianco);color:var(--bianco)}
.filtriNote{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.filtriNote button{background:var(--nero);border:1px solid var(--bordoForte);color:var(--grigio);cursor:pointer;
  font-family:var(--fT);font-size:12.5px;padding:9px 12px;min-height:44px;border-radius:2px;
  max-width:100%;overflow-wrap:anywhere;text-align:left}
.filtriNote button[data-on="1"]{border-color:var(--blu2);color:var(--blu2);background:var(--bluSoft)}
.campiAffiancati{display:grid;grid-template-columns:1fr;gap:0 14px}
@media(min-width:640px){.campiAffiancati{grid-template-columns:repeat(auto-fit,minmax(150px,1fr))}}

/* etichetta "Anteprima": la funzione si vede ma non è operativa. Grigia e
   piccola apposta — deve informare, non gridare */
.tagAnt{font-family:var(--fT);font-size:9.5px;letter-spacing:.08em;text-transform:none;
  border:1px solid var(--grigio2);color:var(--grigio2);padding:1px 6px;border-radius:2px;margin-left:7px;white-space:nowrap}
.tagPiano{font-family:var(--fT);font-size:9.5px;letter-spacing:.08em;text-transform:none;
  border:1px solid var(--linea);color:var(--linea);padding:1px 6px;border-radius:2px;margin-left:7px;white-space:nowrap}
.tagPiano[data-p="ultra"]{border-color:var(--distr2);color:var(--distr2)}

/* agenda del coach: una colonna per giorno, scroll orizzontale SOLO dentro
   il proprio contenitore (mai la pagina) — la griglia settimanale non entra
   in 320px e stringerla la renderebbe intoccabile col dito */
.agendaCoach{display:flex;gap:6px;overflow-x:auto;padding-bottom:8px;margin-top:12px;-webkit-overflow-scrolling:touch}
.agendaCol{flex:0 0 auto;width:64px;display:flex;flex-direction:column;gap:4px}
.agendaTesta{font-family:var(--fT);font-size:12px;color:var(--grigio2);text-align:center;padding-bottom:4px}
.agendaSlot{min-height:44px;border:1px solid var(--bordoForte);background:var(--nero);color:var(--grigio2);
  cursor:pointer;font-family:var(--fT);font-size:12px;border-radius:2px}
.agendaSlot[data-stato="aperto"]{border-color:var(--blu2);background:var(--bluSoft);color:var(--blu2)}
.agendaSlot[data-stato="occupato"]{border-color:var(--verde);background:var(--nero3);color:var(--verde)}
.agendaSlot[data-stato="passato"]{opacity:.35;cursor:default}
.agendaSlot:focus-visible{outline:2px solid var(--bianco);outline-offset:-2px}
.legenda{display:flex;flex-wrap:wrap;gap:14px;margin-top:10px;font-family:var(--fT);
  font-size:11.5px;color:var(--grigio2)}
.legenda i{display:inline-block;width:12px;height:12px;margin-right:6px;vertical-align:-2px;border:1px solid var(--bordo)}
.legenda i[data-stato="aperto"]{border-color:var(--blu2);background:var(--bluSoft)}
.legenda i[data-stato="occupato"]{border-color:var(--verde);background:var(--nero3)}
.legenda i[data-stato="passato"]{opacity:.35}

.msgRiga{display:flex;margin-bottom:8px}
.msgRiga[data-da="coach"]{justify-content:flex-end}
.msgBolla{max-width:min(78%,52ch);border:1px solid var(--bordo);background:var(--nero);padding:10px 12px;
  font-size:14px;line-height:1.5;overflow-wrap:anywhere}
.msgRiga[data-da="coach"] .msgBolla{border-color:var(--blu);background:var(--bluSoft)}

.statoPag{font-family:var(--fT);font-size:10.5px;letter-spacing:.06em;text-transform:none;
  border:1px solid var(--bordo);color:var(--grigio2);padding:2px 7px;border-radius:2px;white-space:nowrap}
.statoPag.maturato{border-color:var(--oro);color:var(--oro)}
.statoPag[class~="in-liquidazione"]{border-color:var(--ambra);color:var(--ambra)}
.statoPag.liquidato{border-color:var(--verde);color:var(--verde)}

.telemetria{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:14px}
.telBox{border:1px dashed var(--bordo);background:var(--nero);padding:14px;min-width:0}
.pianiGrid{display:grid;grid-template-columns:1fr;gap:14px;margin-top:14px}
@media(min-width:820px){.pianiGrid{grid-template-columns:repeat(3,1fr)}}
.pianoCard{border:1px solid var(--bordo);background:var(--nero2);padding:20px;min-width:0}
.pianoCard[data-corrente="1"]{border-color:var(--bianco)}


/* ==================================================================
   STRATO "MURETTO BOX" — fondamenta comuni
   Viene dopo le regole di struttura e le ri-veste: stessi nomi di
   classe, nuova pelle. Le sezioni per schermata seguono sotto.
   ================================================================== */

/* targa / foto */
.targa{display:inline-flex;align-items:center;flex:none;height:30px;min-width:52px;padding:0 9px 0 0;
  background:var(--targa);color:var(--suTarga);border-radius:3px;overflow:hidden;
  font-weight:900;font-style:italic;font-size:17px;letter-spacing:-.02em;line-height:1;
  font-variation-settings:"wdth" 112}
.targa::before{content:"";align-self:stretch;width:5px;margin-right:8px;background:var(--banda,var(--catGT))}
.targa[data-cat="f"]::before{background:var(--banda,var(--catF))}
.targa[data-taglia="sm"]{height:24px;min-width:42px;font-size:14px}
.targa[data-taglia="lg"]{height:44px;min-width:72px;font-size:26px;padding-right:12px}
.targa[data-taglia="lg"]::before{width:7px;margin-right:11px}
.targa[data-taglia="xl"]{height:72px;min-width:112px;font-size:48px;padding-right:18px}
.targa[data-taglia="xl"]::before{width:10px;margin-right:15px}
.irEt{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 8px;border:1px solid var(--bordo);border-radius:3px;
  font-size:12.5px;font-weight:700;color:var(--bianco);white-space:nowrap;flex:none;font-variant-numeric:tabular-nums}
.irEt i{font-style:normal;display:inline-grid;place-items:center;width:16px;height:16px;border-radius:2px;font-size:10.5px;font-weight:900}
.irEt[data-v="0"]{color:var(--grigio2)}
.irEt small{font-weight:500;font-size:11px;color:var(--grigio)}
.irEt[data-v="1"] small{color:var(--verde)}
.irEt[data-taglia="lg"]{height:30px;font-size:15px;padding:0 10px}
.irEt[data-taglia="lg"] i{width:20px;height:20px;font-size:12px}
.rigaAllievo{gap:10px;align-items:center}
.chatTarga{display:inline-flex;align-items:center;gap:8px}
.rigaAllievo>span:not(.targa){flex:1 1 auto;min-width:0}
.allievoId{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:14px 0 4px}
.editorIdTarga{display:flex;flex-direction:column;align-items:flex-start;gap:10px;flex:none}
.irDichiarato{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin-top:14px}
.irDichiarato .campo{margin:0}
.irDichiarato input{max-width:130px}
.idFoto{flex:none;width:52px;height:30px;object-fit:cover;border-radius:3px;display:block;background:var(--nero3)}
.idFoto[data-taglia="lg"]{width:72px;height:44px}
.idFoto[data-taglia="xl"]{width:112px;height:72px}

/* navigazione */
.nav{background:var(--navFondo);border-bottom:1px solid var(--bordo)}
.navin{min-height:60px}
.brand{display:inline-flex;align-items:center;gap:10px;font-weight:900;font-size:17px;letter-spacing:.04em;
  font-variation-settings:"wdth" 125}
.brand .targa{height:24px;min-width:0;font-size:14px;padding-right:7px}
.brand .targa::before{background:var(--viola);width:4px;margin-right:6px}
/* logo ufficiale (public/logo-corda.png, sfondo trasparente) */
.brandLogo{display:block;height:40px;width:auto}
@media (max-width:560px){.brandLogo{height:32px}}
/* marchio: CORDA grande, "Racing Academy" sotto in piccolo, così sul telefono il nome lungo non allarga la barra */
.brandTesto{display:inline-flex;flex-direction:column;align-items:flex-start;line-height:1}
.brandTesto small{font-size:8.5px;font-weight:700;letter-spacing:.32em;text-transform:uppercase;color:var(--viola);
  margin-top:3px;font-variation-settings:"wdth" 100;padding-left:1px}
.navlinks button{font-size:14px;font-weight:500}
.identita{display:inline-flex;align-items:center;gap:8px;font-size:13.5px}
.identita b{font-weight:600}
.appbar{background:var(--nero);border-bottom:1px solid var(--bordo)}
.appbarin{height:48px;gap:2px}
.appbarin button{font-weight:600;font-size:14px;padding:13px 12px;font-variation-settings:"wdth" 105}
.appbarin button[data-on="1"]{border-bottom-color:var(--viola)}

/* bottoni: primario = gesso pieno, secondario = filo, distruttivo = filo rosso */
.b{font-weight:700;font-size:14.5px;letter-spacing:0;font-variation-settings:"wdth" 108;padding:11px 18px;border-radius:3px}
.b:focus-visible{outline:2px solid var(--viola);outline-offset:2px}
.b-rosso,.b-blu{background:var(--bianco);color:var(--suPieno)}
.b-rosso:hover,.b-blu:hover{background:#FFFFFF}
.b-ghost{border-color:var(--bordoForte)}
.b-ghost:hover{border-color:var(--bianco)}
.b-distr{background:transparent;color:var(--distr2);border-color:rgba(239,90,82,.55)}
.b-distr:hover{background:var(--distrSoft);border-color:var(--distr2)}
.b:disabled{opacity:.4;cursor:not-allowed}

/* titoli e testo */
.h1{font-size:clamp(38px,6vw,72px);letter-spacing:-.03em;line-height:.95}
.crd .hero .h1{font-size:clamp(38px,4.6vw,60px);text-wrap:balance}
.h2{font-size:clamp(26px,3.6vw,38px);letter-spacing:-.02em}
.eyebrow{font-size:13px;font-weight:600;color:var(--grigio2)}
.stit{font-size:15px;font-weight:700;color:var(--bianco);font-variation-settings:"wdth" 112;border-bottom-color:var(--bordo)}
.nota,.hintbox,.regole li{color:var(--grigio2)}
.indietro{font-size:13.5px;font-weight:600;color:var(--grigio)}
.indietro:hover{color:var(--bianco)}

/* campi */
.campo > label,.frow > label{font-size:13px;font-weight:600;color:var(--grigio)}
.campo input:not([type="checkbox"]):not([type="radio"]),.campo select,.campo textarea,
.frow select,.frow input:not([type="checkbox"]):not([type="radio"]),.chatInput input{
  font-family:var(--fT);font-size:14.5px;background:var(--nero);border-color:var(--bordoForte);border-radius:3px}
.campo input:focus,.campo select:focus,.campo textarea:focus,.frow select:focus,.frow input:focus,.chatInput input:focus{
  outline:none;border-color:var(--viola);box-shadow:0 0 0 1px var(--viola)}
.checkgrid label{border-color:var(--bordoForte);font-size:13.5px;border-radius:3px;color:var(--grigio);transition:none}
.checkgrid label:has(input:checked){border-color:var(--viola);color:var(--bianco);background:var(--violaSoft);transform:none}
.checkgrid input,.opz > input,.prefEmail input{accent-color:var(--viola)}
.tabs{border-color:var(--bordoForte);border-radius:3px;overflow:hidden}
.tabs button{font-weight:700}
.tabs button[data-on="1"][data-r="pilota"],.tabs button[data-on="1"][data-r="coach"]{background:var(--bianco);color:var(--suPieno)}

/* stati della forbice: quadratino colorato + testo, su fondo pannello */
.stato{font-size:12.5px;font-weight:700;letter-spacing:0;padding:4px 9px;border-radius:2px;background:var(--nero3);
  font-variation-settings:"wdth" 100;white-space:nowrap}
.stato::before,.stato-consigliato::before,.stato-neutro::before,.stato-avviso::before{
  width:8px;height:8px;border:0;border-radius:1px;background:currentColor;margin-right:7px}
.stato-consigliato{background:var(--verdeSoft);color:var(--verde)}
.stato-neutro{background:var(--nero3);color:var(--grigio)}
.stato-avviso{background:var(--ambraSoft);color:var(--ambra)}
.irTag{font-size:11.5px;font-weight:600;letter-spacing:0;color:var(--ambra);border-color:rgba(242,200,75,.5)}
.irTag.ok{color:var(--verde);border-color:rgba(76,201,138,.5)}
.origineTag,.statoPag{font-size:11.5px;letter-spacing:0}
.chip{font-size:12px;letter-spacing:0;border-radius:2px}
.chip.p{border-color:var(--viola);color:var(--viola)}
.badge{background:var(--viola);color:var(--suPieno);font-weight:800}

/* riquadri */
.blocco,.kbox,.filtri,.metric,.porta,.authbox,.pianoCard,.chatBox{border-radius:4px;border-color:var(--bordo)}
.notaBox{border-radius:3px}
.notaBox.ambra{border:0;border-left:3px solid var(--ambra);background:var(--nero3);border-radius:0 3px 3px 0}
.notaBox.ambra b{color:var(--ambra)}
.notaBox.rossa{border-color:var(--bordoForte);background:var(--nero2)}
.notaBox.rossa b{color:var(--bianco)}
.ok{border-color:rgba(76,201,138,.5);background:var(--verdeSoft);border-radius:4px}
.avviso{border-color:rgba(242,200,75,.45);background:var(--ambraSoft);border-radius:3px}
.kval{font-weight:800;font-size:32px;font-variation-settings:"wdth" 88;font-variant-numeric:tabular-nums}
.klab{font-size:13px;font-weight:600}
.numero-eroe{color:var(--verde)}
.apri{font-size:13.5px;font-weight:600}
.emailBanner{background:var(--nero2);color:var(--bianco);border-bottom:1px solid var(--bordo);box-shadow:inset 3px 0 0 var(--viola)}
.emailBanner button{color:var(--bianco)}
.msg.mio{background:var(--bianco);color:var(--suPieno)}
.rangefill,.orebarfill{background:var(--viola)}
.rangewrap input[type="range"]::-webkit-slider-thumb{background:var(--bianco);border-color:var(--nero)}
.rangewrap input[type="range"]::-moz-range-thumb{background:var(--bianco);border-color:var(--nero)}

@media(max-width:640px){.navcta{flex-basis:auto}}
.slot{border-radius:4px;border-color:var(--bordoForte)}
.slot code{font-family:var(--fT);font-weight:700;letter-spacing:.02em;border-radius:2px}
.slot span{color:var(--grigio2);letter-spacing:0}
.media{border-radius:4px}
.media.telefono{display:flex;justify-content:center;padding:18px 0}
.media.telefono video{width:auto;height:100%;max-width:100%;object-fit:contain;border-radius:14px;border:1px solid var(--bordo)}

/* ---- accesso e candidatura ---- */
.auth{min-height:calc(100vh - 60px)}
.authbox{padding:32px}
.colonna{max-width:760px}
.colonna .campo{margin-bottom:20px}
.settori{list-style:none;margin:8px 0 28px;padding:0;display:grid;grid-template-columns:repeat(var(--n,3),1fr);gap:4px}
.settori li{border-top:4px solid var(--bordoForte);padding-top:8px;font-size:13px;color:var(--grigio2);font-weight:600}
.settori li span{color:inherit;margin-right:4px}
.settori li[data-stato="fatto"]{border-top-color:var(--verde);color:var(--grigio)}
.settori li[data-stato="ora"]{border-top-color:var(--viola);color:var(--bianco)}

/* gli slider non sono campi: niente bordo/fondo dei campi testo */
.crd .rangewrap input[type="range"]{border:0;background:transparent;padding:0;min-height:0;box-shadow:none}
.rangetrack{background:var(--bordoForte)}

/* ---- testata di pagina dell'area pilota/coach ---- */
.paginaTesta{display:flex;justify-content:space-between;align-items:baseline;gap:16px;flex-wrap:wrap;
  margin:36px 0 22px;padding-bottom:14px;border-bottom:1px solid var(--bordo)}
.paginaTitolo{font-size:clamp(28px,3.4vw,40px)}
.paginaConta{color:var(--grigio);font-size:15px}
.tabGuad{display:flex;flex-direction:column}
.tabGuadRiga{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:4px 18px;align-items:baseline;padding:10px 0;border-bottom:1px solid var(--bordoTenue)}
.tabGuadRiga > :nth-child(n+2){text-align:right;min-width:88px}
@media (max-width:520px){.tabGuadRiga{font-size:14.5px;gap:4px 12px}.tabGuadRiga > :nth-child(n+2){min-width:76px}}
.tabGuadTesta{font-size:13px;color:var(--grigio);padding-top:0}
.tabGuadRiga[data-forte="1"]{font-weight:700;border-top:1px solid var(--bordoForte)}
.tabGuadRiga[data-tenue="1"]{color:var(--grigio)}
.tabGuadRiga:last-child{border-bottom:0}

/* ---- home ---- */
.homeNumeri{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin:14px 0 8px}
.homeNum{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;gap:6px;padding:16px;
  background:var(--nero2);border:1px solid var(--bordo);min-height:104px}
.homeNum:hover:not(:disabled),.homeNum:focus-visible{border-color:var(--bordoForte)}
.homeNum:focus-visible{outline:2px solid var(--viola);outline-offset:2px}
.homeNum[data-tono="ambra"]{border-color:var(--ambra);background:var(--ambraSoft)}
.homeNumEt{font-size:13px;color:var(--grigio)}
.homeNumVal{font-size:22px;font-weight:700;font-variation-settings:"wdth" 112;line-height:1.15}
.homeNumNota{font-size:13px;color:var(--grigio2)}
.homeGriglia{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}
/* guida in app */
.primiPassi{border:1px solid var(--blu2);background:var(--bluSoft);padding:16px 18px;margin:0 0 18px}
.ppTesta{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
.ppTesta h2{font-size:18px;margin:0;color:var(--bianco)}
.ppLista{list-style:none;padding:0;margin:8px 0 0;display:flex;flex-direction:column}
.ppLista li{display:flex;align-items:center;gap:12px;padding:10px 0;border-top:1px solid var(--bordo)}
.ppLista li:first-child{border-top:0}
.ppNum{flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:13px;border:1px solid var(--bordoForte);color:var(--grigio2)}
.ppLista li[data-fatto="1"] .ppNum{background:var(--blu2);border-color:var(--blu2);color:var(--suPieno)}
.ppLista li[data-fatto="1"] .ppTesto b{color:var(--grigio);text-decoration:line-through}
.ppLista li[data-prossimo="1"] .ppNum{border-color:var(--blu2);color:var(--blu2)}
.ppTesto{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;font-size:13.5px;line-height:1.45}
.ppTesto b{color:var(--bianco)}
.ppTesto span{color:var(--grigio2)}
.ppLista .b{flex:none}
.suggerimento{border:1px solid var(--viola);background:var(--violaSoft);padding:12px 14px;margin-top:16px;font-size:13.5px;line-height:1.55}
.suggerimento b{color:var(--viola)}
.suggAzioni{display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px;margin-top:8px}
.suggAzioni .linkBtn{margin-top:0}
.guidaBtn{min-width:44px;font-weight:800}
.guidaBtn[aria-pressed="true"]{border-color:var(--viola);color:var(--viola)}
.faq{border-top:1px solid var(--bordo);padding:12px 0}
.faq:first-child{border-top:0;padding-top:0}
.faq summary{cursor:pointer;font-weight:700;color:var(--bianco);min-height:28px}
.faq p{margin-top:8px;color:var(--grigio2);line-height:1.6;font-size:14px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
/* materiali: pagina della settimana e archivio file */
.post{border-top:1px solid var(--bordo);padding:16px 0}
.post:first-child{border-top:0;padding-top:0}
.postMeta{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.postMeta .chip{margin:0}
.chipRiservato{border-color:var(--ambra);color:var(--ambra)}
.postData{font-family:var(--fT);font-size:11px;color:var(--grigio);margin-left:auto;white-space:nowrap}
.postTitolo{font-size:18px;margin:10px 0 6px;color:var(--bianco);overflow-wrap:anywhere}
.postTesto{white-space:pre-wrap;line-height:1.6;font-size:14px;color:var(--grigio2);overflow-wrap:anywhere}
.postImmagini{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px;margin-top:12px}
.postImg{all:unset;box-sizing:border-box;position:relative;display:block;aspect-ratio:16/10;background:var(--nero3);cursor:zoom-in;overflow:hidden;border:1px solid var(--bordo)}
.postImg img{width:100%;height:100%;object-fit:cover;display:block}
.togliImg{position:absolute;top:4px;right:4px;width:32px;height:32px;border-radius:50%;border:0;background:rgba(0,0,0,.75);color:#fff;font-size:18px;cursor:pointer}
.imgGrande{position:fixed;inset:0;z-index:80;background:rgba(0,0,0,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px}
.imgGrande img{max-width:100%;max-height:80vh;object-fit:contain}
.videoYt{position:relative;aspect-ratio:16/9;margin-top:12px;background:#000}
.videoYt iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.progresso{height:8px;background:var(--nero3);border:1px solid var(--bordo);margin:10px 0;overflow:hidden}
.progresso span{display:block;height:100%;background:var(--blu2);transition:width .2s}
.sceltaVis{border:0;padding:0;margin:0 0 14px}
.sceltaVis legend{font-family:var(--fT);font-size:14px;font-weight:600;color:var(--grigio2);margin-bottom:6px}
.sceltaVis label{display:flex;gap:10px;align-items:flex-start;padding:8px 0;font-size:13.5px;line-height:1.5;cursor:pointer}
.sceltaVis input{margin-top:3px;width:18px;height:18px;flex:none}
.rigaFile{gap:12px}
.rigaFile > span:last-child{flex:none}
.rigaFile .b{white-space:nowrap}
.rigaFileTesto{display:flex;flex-direction:column;gap:3px;min-width:0;overflow-wrap:anywhere}
.errCampo{display:block;color:var(--rosso2);font-size:12.5px;margin-top:4px}
.bannerAnticipato{background:var(--nero2);border-bottom:1px solid var(--ambra);padding:10px 0}
.bannerAnticipato p{margin:0;font-size:13px;line-height:1.55;color:var(--grigio2)}
.bannerAnticipato p b{color:var(--ambra)}
.bannerAnticipato .linkBtn{margin-top:0;color:var(--bianco)}
.attesaForm{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px;align-items:stretch}
.attesaForm input{flex:1 1 220px;min-height:44px;font-size:16px}
.attesaForm .b{min-height:44px}
.attesaForm .erroreBox{flex-basis:100%}
.attesaForm.compatto{margin-top:8px}
.attesaOk{color:var(--verde);font-size:13.5px;margin:10px 0 0}
.linkBtn{all:unset;cursor:pointer;color:var(--grigio);font-size:12.5px;text-decoration:underline;margin-top:10px;display:inline-block}
.segnala{margin-top:10px}
.homeCartella{all:unset;box-sizing:border-box;cursor:pointer;position:relative;display:flex;flex-direction:column;gap:6px;
  padding:16px 40px 16px 16px;background:var(--nero2);border:1px solid var(--bordo);min-height:96px}
.homeCartella:hover,.homeCartella:focus-visible{border-color:var(--viola)}
.homeCartella:focus-visible{outline:2px solid var(--viola);outline-offset:2px}
.homeCartTit{font-weight:700;font-size:16px;display:flex;align-items:center;gap:8px}
.homeCartConta{font-size:12px;font-weight:600;color:var(--viola);background:var(--violaSoft);padding:2px 7px;border-radius:999px}
.homeCartDesc{font-size:14px;color:var(--grigio);line-height:1.45}
.homeCartVai{position:absolute;right:16px;top:50%;transform:translateY(-50%);color:var(--grigio2);font-size:18px}

/* ---- cerca coach: filtri a lato, risultati come classifica ---- */
.lockRiga{display:flex;gap:16px 24px;align-items:center;justify-content:space-between;flex-wrap:wrap;
  border:1px solid rgba(242,200,75,.4);background:var(--ambraSoft);border-radius:4px;padding:16px 18px;margin-bottom:24px}
.lockRiga p{margin:0;color:var(--grigio);font-size:14.5px;line-height:1.55;max-width:70ch}
.lockRiga b{color:var(--bianco)}
.cercaGrid{display:grid;gap:24px;grid-template-columns:1fr;align-items:start;margin-bottom:56px}
@media(min-width:960px){.cercaGrid{grid-template-columns:290px minmax(0,1fr);gap:32px}}
.filtriLato{margin:0}
@media(min-width:960px){.filtriLato{position:sticky;top:124px}}
.filtriLato .frow{flex-direction:column;align-items:stretch;gap:8px;padding:14px}
.filtriLato .frow > label{width:auto;display:flex;justify-content:space-between;gap:8px}
.filtriLato .frow .nn{color:var(--grigio2);font-weight:500}
.filtriLato .fhead{align-items:center}
.crd .azzera{min-height:0;padding:2px 8px;font-size:12.5px;font-weight:700;color:var(--viola);background:none;border:1px solid var(--bordo);border-radius:2px;cursor:pointer}
/* ---- i miei risultati ---- */
.grafico{margin:22px 0 6px;border:1px solid var(--bordo);border-radius:3px;background:var(--nero2);padding:16px 18px 12px}
.graficoTesta{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:14px}
.graficoTesta > span:first-child{display:flex;flex-direction:column;gap:2px}
.graficoTesta .aiuto{margin:0}
.graficoValore{display:flex;align-items:baseline;gap:8px}
.graficoValore b{font-size:24px;font-weight:800}
.graficoArea{display:grid;grid-template-columns:48px 1fr;gap:8px}
.graficoY{position:relative;height:220px}
.graficoY span{position:absolute;right:0;transform:translateY(-50%);font-size:11.5px;color:var(--grigio2)}
.graficoPiano{position:relative;height:220px}
.graficoPiano svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.graficoRiga{stroke:var(--bordo);stroke-width:1}
.graficoFondo{fill:var(--serie);opacity:.10}
.graficoLinea{fill:none;stroke:var(--serie);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.graficoMirino{stroke:var(--grigio2);stroke-width:1;stroke-dasharray:3 3}
.graficoPunto{position:absolute;width:8px;height:8px;margin:-4px 0 0 -4px;border-radius:50%;background:var(--serie);
  box-shadow:0 0 0 2px var(--nero2);pointer-events:none}
.graficoPunto[data-on="1"]{width:12px;height:12px;margin:-6px 0 0 -6px}
.crd .graficoBersaglio{position:absolute;top:0;bottom:0;transform:translateX(-50%);min-height:0;padding:0;border:0;background:transparent;cursor:crosshair}
.crd .graficoBersaglio:focus-visible{outline:2px solid var(--viola);outline-offset:-2px}
.graficoTip{position:absolute;z-index:2;transform:translate(12px,-50%);display:flex;flex-direction:column;gap:2px;white-space:nowrap;
  background:var(--nero);border:1px solid var(--bordoForte);border-radius:3px;padding:8px 10px;font-size:12.5px;color:var(--grigio);pointer-events:none}
.graficoTip[data-lato="sx"]{transform:translate(calc(-100% - 12px),-50%)}
.graficoTip b{color:var(--bianco);font-size:14px}
.graficoX{display:flex;justify-content:space-between;margin:8px 0 0 56px}
@media(max-width:560px){.grafico{padding:14px 12px 10px}.graficoArea{grid-template-columns:40px 1fr}.graficoY,.graficoPiano{height:180px}.graficoX{margin-left:48px}}
.gare{border:1px solid var(--bordo);border-radius:3px;margin-top:16px;background:var(--nero2)}
.garaRiga{display:grid;grid-template-columns:110px minmax(0,1.6fr) 200px 70px 150px 80px;gap:14px;align-items:center;
  padding:12px 16px;border-top:1px solid var(--bordo)}
.garaRiga > span{display:flex;flex-direction:column;gap:2px;min-width:0}
.garaRiga .aiuto{margin:0;font-size:12.5px}
.garaTesta{border-top:0;padding-top:10px;padding-bottom:10px;font-size:12px;font-weight:700;color:var(--grigio2);background:var(--nero)}
.garaRiga[data-podio="1"]{box-shadow:inset 3px 0 0 var(--viola)}
.garaLuogo b{overflow:hidden;text-overflow:ellipsis}
.garaPos{flex-direction:row !important;flex-wrap:wrap;align-items:baseline;gap:4px 6px !important}
.garaQ{color:var(--grigio);font-size:15px}
.garaFreccia{color:var(--grigio2)}
.garaArr{font-size:20px;font-weight:800}
.garaDelta{width:100%;font-size:12px;font-weight:700;color:var(--distr2)}
.garaDelta[data-su="1"]{color:var(--verde)}
.garaMeteo[data-pista="bagnata"] b{color:var(--ambra)}
.garaIr b{font-size:17px}
.dx{text-align:right;align-items:flex-end}
.etichettaMobile{display:none}
@media(max-width:860px){
  .garaTesta{display:none}
  .garaRiga{grid-template-columns:1fr auto;grid-template-areas:"luogo ir" "pos pos" "data sof" "meteo meteo";gap:8px 12px;padding:14px}
  .garaData{grid-area:data;flex-direction:row !important;gap:8px !important;align-items:baseline}
  .garaLuogo{grid-area:luogo}.garaPos{grid-area:pos}.garaSof{grid-area:sof;flex-direction:row !important;align-items:baseline;gap:4px !important;justify-content:flex-end}
  .garaMeteo{grid-area:meteo;flex-direction:row !important;gap:8px !important;align-items:baseline}
  .garaIr{grid-area:ir}
  .etichettaMobile{display:inline;font-size:12.5px;color:var(--grigio2)}
}
.calSerie{border:1px solid var(--bordo);background:var(--nero);border-radius:3px;padding:10px 12px}
.calOra{margin:0;display:flex;flex-direction:column;gap:2px;font-size:14px}
.calOra .nn{font-size:12px}
.calSerie details{margin-top:8px;font-size:13px}
.calSerie summary{cursor:pointer;color:var(--grigio);font-weight:600}
.calLista{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:2px}
.calLista li{display:grid;grid-template-columns:34px 52px 1fr;gap:6px;padding:4px 6px;border-radius:2px;color:var(--grigio)}
.calLista li[data-fatta="1"]{opacity:.55}
.calLista li[data-ora="1"]{background:var(--violaSoft);color:var(--bianco);box-shadow:inset 2px 0 0 var(--viola)}
.checkLista{flex-direction:column;gap:2px;margin:0}
.checkLista label{border:0;padding:6px 8px;margin:0 -8px;white-space:normal;flex-shrink:1;min-height:0;width:auto}
.checkLista label:has(input:checked){background:var(--violaSoft)}
.checkLista label:has(input:disabled){opacity:.45;cursor:not-allowed}
@media(max-width:959.98px){
  .crd .checkLista{flex-direction:row;flex-wrap:wrap;gap:6px}
  .crd .checkLista label{border:1px solid var(--bordoForte);border-radius:3px;margin:0;padding:6px 10px;
    min-height:40px;width:auto;flex:0 1 auto;font-size:13px}
  .crd .checkLista label:has(input:checked){border-color:var(--viola)}
  .crd .checkLista .opz{min-height:40px;align-items:center}
  .crd .checkLista input{height:18px;min-height:0;width:18px;margin:0}
}

.classifica{margin:0}
.classRiga{border-bottom:1px solid var(--bordoTenue)}
.classRiga:last-child{border-bottom:0}
.classRiga .notaBox{margin:0 16px 16px}
.classifica .cc{display:grid;grid-template-columns:22px auto minmax(0,1fr) auto;gap:6px 16px;align-items:start;
  border:0;border-radius:0;background:none;padding:18px 16px;transform:none;transition:background .12s}
.classifica .cc:hover{background:var(--nero3);transform:none}
.classifica .cc:focus-visible{outline:2px solid var(--viola);outline-offset:-2px}
.classifica .cc[data-primo="1"]{box-shadow:inset 3px 0 0 var(--viola)}
.classifica .torrePos{padding-top:10px}
.ccCorpo{display:flex;flex-direction:column;gap:4px;min-width:0}
.classifica .ccnome{font-size:19px;font-weight:700;font-variation-settings:"wdth" 110}
.classifica .ccsub{font-size:13px;color:var(--grigio2);line-height:1.45}
.classifica .fit{margin-top:6px;border:0;background:none;padding:0;font-size:13.5px;color:var(--grigio);
  display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center}
.classifica .fit b{color:var(--verde)}
.classifica .fit.no{color:var(--grigio2)}
.classifica .fit .chip{margin:0}
.ccDati{display:flex;flex-direction:column;align-items:flex-end;gap:6px;text-align:right}
.classifica .ccbig{font-size:26px;color:var(--verde);font-variation-settings:"wdth" 86;line-height:1}
.classifica .cc[data-primo="1"] .ccbig{color:var(--viola)}
.classifica .ccbig small{display:block;font-size:12.5px;color:var(--grigio2);font-weight:500;margin-top:4px;font-variation-settings:"wdth" 100}
.classifica .prezzo{font-size:17px;font-weight:700}
.classifica .prezzo small{font-size:12px}
@media(max-width:640px){
  .classifica .cc{grid-template-columns:auto minmax(0,1fr);padding:16px 14px}
  .classifica .torrePos{display:none}
  .ccDati{grid-column:1 / -1;flex-direction:row;align-items:baseline;justify-content:space-between;flex-wrap:wrap;
    text-align:left;border-top:1px solid var(--bordoTenue);padding-top:10px;margin-top:4px}
  .classifica .ccbig small{display:inline;margin-left:4px}
}

/* ---- scheda coach ---- */
.stit span + span{color:var(--grigio2);font-weight:500;font-variation-settings:"wdth" 100}
@media(max-width:640px){.targa[data-taglia="xl"]{height:56px;min-width:88px;font-size:36px}.idFoto[data-taglia="xl"]{width:88px;height:56px}}
.schedaTesta{display:grid;grid-template-columns:auto minmax(0,1fr);gap:14px 20px;align-items:center;margin-top:10px}
.schedaNome .ccsub{font-size:14px;color:var(--grigio);margin-top:8px}
.schedaAzioni{grid-column:1 / -1;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
@media(min-width:760px){.schedaTesta{grid-template-columns:auto minmax(0,1fr) auto}.schedaAzioni{grid-column:auto}}
.schedaKpi{display:grid;grid-template-columns:repeat(2,1fr);margin:26px 0 4px;border-top:1px solid var(--bordo);border-bottom:1px solid var(--bordo)}
@media(min-width:640px){.schedaKpi{grid-template-columns:repeat(4,1fr)}}
.schedaKpi div{padding:14px 0}
.schedaKpi b{display:block;font-size:30px;font-weight:800;line-height:1.1}
.schedaKpi span{font-size:13px;color:var(--grigio2)}
.schedaGrid{display:grid;grid-template-columns:1fr;gap:0 40px;align-items:start}
@media(min-width:1000px){.schedaGrid{grid-template-columns:minmax(0,1fr) 340px}
  .schedaLato{position:sticky;top:110px}}
.schedaLato .offerteGrid{grid-template-columns:1fr;gap:8px}
.offertaCard{display:grid;grid-template-columns:1fr auto;align-items:center;gap:2px 12px;text-align:left;border-radius:3px;border-color:var(--bordo)}
.offertaCard .kval{font-size:20px !important;margin:0}
.offertaCard .ccsm{grid-column:1;font-size:13px}
.offertaCard .b{grid-column:2;grid-row:1 / span 2;margin:0 !important;width:auto !important}
.ccsm{font-size:13px;color:var(--grigio2)}
.recens{border-left-color:var(--bordoForte)}
.recmeta{font-size:13px}

.acqTesta{display:flex;gap:16px;align-items:center;margin-bottom:22px}
.colonna .indietro{margin-bottom:4px}
.colonna > .settori:first-child{margin-top:32px}

/* ---- calendario di allocazione: libero = slot acceso, il resto si spegne ---- */
.calGrid{background:var(--bordoTenue);border-color:var(--bordo);border-radius:4px;overflow:hidden}
.calGridHeadCell,.calGridOra{background:var(--nero2);letter-spacing:0;font-size:12px}
.calGridHeadCell b{font-size:17px;font-weight:800;font-variation-settings:"wdth" 90}
.calCell{background:var(--nero);font-size:11px;min-height:36px}
/* colori del calendario, una regola per stato, uguali in griglia, agenda e legenda:
   verde = libero (si puo' prenotare), viola pieno = scelto da te,
   scuro e vuoto = non prenotabile, tratteggio = gia' passato */
.calCell[data-stato="libero"]{background:var(--verdeSoft);color:var(--verde);font-weight:700;
  box-shadow:inset 0 0 0 1px rgba(76,201,138,.55)}
.calCell[data-stato="libero"]:hover{background:rgba(76,201,138,.24);box-shadow:inset 0 0 0 2px var(--verde)}
.calCell[data-stato="libero"]:focus-visible{outline:2px solid var(--verde);outline-offset:-2px}
.calCell[data-stato="selezionato"]{background:var(--viola);color:var(--suPieno);font-weight:800;
  box-shadow:inset 0 0 0 2px var(--viola)}
.calCell[data-stato="occupato"],.calCell[data-stato="non-disponibile"]{background:var(--nero);color:transparent;opacity:1;cursor:not-allowed}
.calCell[data-stato="passato"]{background:repeating-linear-gradient(135deg,transparent 0 6px,var(--trama) 6px 12px),var(--nero);opacity:1;cursor:not-allowed}
.calAgendaRow{border-radius:3px;font-size:14px}
.calAgendaRow[data-stato="libero"]{background:var(--verdeSoft);border-color:rgba(76,201,138,.55);color:var(--bianco)}
.calAgendaRow[data-stato="libero"] .ccsm{color:var(--verde);font-weight:700}
.calAgendaRow[data-stato="selezionato"]{background:var(--viola);color:var(--suPieno);border-color:var(--viola)}
.calAgendaRow[data-stato="selezionato"] .ccsm{color:var(--suPieno);font-weight:700}
.calAgendaRow[data-stato="occupato"],.calAgendaRow[data-stato="non-disponibile"],
.calAgendaRow[data-stato="passato"]{min-height:34px;padding:6px 14px;font-size:12.5px;margin-bottom:3px}
.calAgendaRow[data-stato="passato"]{background:repeating-linear-gradient(135deg,transparent 0 6px,var(--trama) 6px 12px),var(--nero)}
.calNavLabel{font-size:13.5px;color:var(--grigio)}
.calConta{font-size:13.5px;color:var(--grigio);margin:0 0 6px}
.calConta b{color:var(--verde)}

.calLegenda i[data-stato="libero"]{background:var(--verdeSoft);border-color:var(--verde)}
.calLegenda i[data-stato="selezionato"]{background:var(--viola);border-color:var(--viola)}
.calLegenda i[data-stato="spento"]{background:var(--nero);border-color:var(--bordo)}
.calLegenda i[data-stato="passato"]{background:repeating-linear-gradient(135deg,transparent 0 3px,rgba(255,255,255,.18) 3px 5px),var(--nero);border-color:var(--bordo)}
.legenda{font-size:13px;color:var(--grigio)}
/* ---- pagine legali ---- */
.legale{max-width:760px;padding-bottom:40px}
.legale h2{font-size:18px;margin:28px 0 8px}
.legale p,.legale li{font-size:15px;line-height:1.6;color:var(--grigio)}
.legale ul{padding-left:20px;margin:8px 0}
.legale li{margin:4px 0}
.legaleNav{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0 18px}
.legaleNav button{min-height:40px;padding:6px 14px;border:1px solid var(--bordo);background:var(--nero);color:var(--grigio);border-radius:3px;font-size:14px;cursor:pointer}
.legaleNav button[data-on="1"]{border-color:var(--viola);color:var(--bianco);background:var(--violaSoft)}
.legaleBozza{border-color:var(--ambra);margin-bottom:22px}
.piedeLegale{padding:22px 0 34px;border-top:1px solid var(--bordo);margin-top:30px}
.linkLegali{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:13px}
.linkLegali a{color:var(--grigio2);text-decoration:none;min-height:32px;display:inline-flex;align-items:center}
.linkLegali a:hover{color:var(--bianco);text-decoration:underline}
.accettaTermini{display:flex;gap:10px;align-items:flex-start;margin:12px 0 4px;font-size:13.5px;line-height:1.5;color:var(--grigio);cursor:pointer}
.accettaTermini input{width:20px;height:20px;flex:none;margin-top:1px;accent-color:var(--viola)}
.accettaTermini a{color:var(--bianco)}
.eliminaAccount{margin:40px 0 24px;padding-top:22px;border-top:1px solid var(--bordo)}
.eliminaAccount h2{font-size:17px;margin:0 0 6px}
.eliminaAccount ul{margin:6px 0 0;padding-left:18px}
.eliminaAccount li{margin:4px 0}
.eliminaAzioni{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
.eliminaAzioni .b{min-height:44px}
@media(max-width:640px){.calLegenda{display:none}}

/* ---- il mio percorso: a sinistra cosa succede, a destra con chi e con quante ore ---- */
.percorsoGrid{display:grid;grid-template-columns:1fr;gap:0 40px;align-items:start;margin-bottom:48px}
@media(min-width:1000px){.percorsoGrid{grid-template-columns:minmax(0,1fr) 380px}}
.percorsoMain > .stit:first-child,.percorsoLato > .stit:first-child{margin-top:0}
.percorsoLato .metric .big,.percorsoLato .kval{font-size:34px}
.oreSaldo{color:var(--bianco) !important;font-size:26px !important}
.azsess{font-family:var(--fT);font-size:13px;font-weight:600;letter-spacing:0;border-color:var(--bordoForte);border-radius:3px;padding:7px 12px;background:transparent}
.azsess.avvia{background:var(--verde);color:var(--suPieno);border-color:var(--verde)}
.azsess.avvia:hover{background:#6BD9A0}
.azsess.sposta{color:var(--bianco)}
.azsess.sposta:hover{border-color:var(--bianco)}
.azsess.cancella{color:var(--distr2);border-color:rgba(239,90,82,.45)}
.recmeta{gap:8px 12px;align-items:center}

/* ---- scheda pilota / profilo coach: scelta dell'identita' ---- */
.editorId{display:flex;gap:20px;align-items:flex-start;flex-wrap:wrap}
.editorIdCampi{flex:1;min-width:220px}
.editorIdAzioni{display:flex;gap:8px;flex-wrap:wrap}
.aiuto{margin:6px 0 0;font-size:13px;line-height:1.5;color:var(--grigio2)}
.serieRiga .aiuto{margin:0}
.duoSelect{display:grid;grid-template-columns:1fr 1fr;gap:8px}
@media(max-width:560px){.duoSelect{grid-template-columns:1fr}}
.completa{border:1px solid var(--bordo);background:var(--nero2);border-radius:3px;padding:14px 16px;margin:4px 0 8px}
.completa[data-piena="1"]{border-color:rgba(76,201,138,.45)}
.completaTesta{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.completaBarra{height:6px;background:var(--nero3);border-radius:3px;margin-top:10px;overflow:hidden}
.completaBarra span{display:block;height:100%;background:var(--verde);transition:width .25s}
.completaManca{margin:10px 0 0}
.completaManca a{color:var(--bianco);text-decoration:underline;text-underline-offset:3px}
.serieCorse{display:grid;gap:6px;margin-bottom:6px}
.serieRiga{display:flex;align-items:center;justify-content:space-between;gap:10px;border:1px solid var(--bordo);
  background:var(--nero2);border-radius:3px;padding:10px 12px}
.serieRiga > div{display:flex;flex-direction:column;gap:2px;min-width:0}
.serieRiga .apri{flex:none}
.colonna .stit[id]{scroll-margin-top:90px}
.bandaScelta{border:0;margin:0 0 14px;padding:0}
.bandaScelta legend{font-size:13px;font-weight:600;color:var(--grigio);margin-bottom:8px;padding:0}
.bandaLista{display:flex;flex-wrap:wrap;gap:8px}
.crd .bandaPunto{width:30px;height:30px;min-height:0;padding:0;border-radius:50%;border:2px solid transparent;
  box-shadow:inset 0 0 0 2px var(--nero);cursor:pointer}
.crd .bandaPunto[aria-pressed="true"]{border-color:var(--bianco)}
.crd .bandaPunto:focus-visible{outline:2px solid var(--viola);outline-offset:2px}
.fileBtn{position:relative;display:inline-flex;align-items:center;cursor:pointer}
.fileBtn input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%}
.fileBtn:focus-within{outline:2px solid var(--viola);outline-offset:2px}

/* ---- stanza sessione ---- */
.stanzaTesta{display:flex;align-items:center;gap:10px 12px;flex-wrap:wrap;margin:10px 0 18px}
.stanzaTesta h1{margin-left:6px}
.stanzaLive{margin-left:auto;display:inline-flex;align-items:center;gap:8px;font-size:13.5px;color:var(--verde);font-weight:700}
.stanzaLive::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--verde)}
.stanzaVideo{border-radius:4px;border-color:var(--bordoForte)}

/* ---- area coach ---- */
.sessRiga{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px 16px;align-items:center;
  padding:14px 16px;border-bottom:1px solid var(--bordoTenue)}
.sessRiga:last-child{border-bottom:0}
.sessRiga[data-primo="1"]{background:var(--nero3);box-shadow:inset 3px 0 0 var(--viola)}
.sessInfo{display:flex;flex-direction:column;gap:2px;min-width:0}
.sessInfo b{font-size:16px}
.sessRiga .azioni{display:flex;gap:8px;flex-wrap:wrap;margin:0}
.sessRiga .azioni .b{padding:8px 12px;font-size:13.5px}
@media(max-width:860px){.sessRiga{grid-template-columns:auto minmax(0,1fr)}.sessRiga .azioni{grid-column:1 / -1}}
.ccbig{color:var(--bianco)}
.chip.avv{border-color:rgba(242,200,75,.5);color:var(--ambra)}
.cc{border-color:var(--bordo);border-radius:4px}
.lista .cc:hover{border-color:var(--bordoForte);transform:none}
.specbox-item{background:transparent;border-color:var(--bordoForte);color:var(--grigio);font-weight:500;border-radius:2px}
.tabTesta{letter-spacing:0;font-size:12.5px}
.kbox .kval{font-size:30px}

.apriDistr{color:var(--distr2)}
.agendaCoach{gap:4px}
@media(min-width:760px){.agendaCol{flex:1 1 0;width:auto}}
.agendaTesta{font-size:12.5px;color:var(--grigio)}
.agendaSlot{border-color:var(--bordoTenue);background:var(--nero);color:var(--grigio2);border-radius:3px;font-variant-numeric:tabular-nums}
.agendaSlot:hover{border-color:var(--bordoForte)}
.agendaSlot[data-stato="aperto"]{background:var(--nero3);border-color:var(--viola);color:var(--bianco);font-weight:700}
.agendaSlot[data-stato="occupato"]{background:var(--verdeSoft);border-color:var(--verde);color:var(--verde);font-weight:700}
.agendaSlot[data-stato="passato"]{opacity:.3}
.legenda i[data-stato="aperto"]{background:var(--nero3);border-color:var(--viola)}
.legenda i[data-stato="occupato"]{background:var(--verdeSoft);border-color:var(--verde)}

.msgRiga[data-da="coach"] .msgBolla{background:var(--bianco);color:var(--suPieno);border-color:var(--bianco)}
.msgBolla{border-radius:3px;background:var(--nero3);border-color:var(--bordo)}
.msg{border-radius:3px}
.pianoCard{border-radius:4px}
.pianoCard[data-corrente="1"]{border-color:var(--viola);box-shadow:inset 0 3px 0 var(--viola)}
.filtriNote button,.tabsVista button{border-radius:3px}

.irTag.neutro{color:var(--grigio);border-color:var(--bordoForte)}
.rigaTop{gap:16px;align-items:center}


/* telemetria */
.teleCodice{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;margin-top:16px;padding:18px 12px;border:1px dashed var(--bordoForte);border-radius:4px}
.teleCodice b{font-size:44px;letter-spacing:.12em;line-height:1}
.teleCond{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:1px;background:var(--bordo);border:1px solid var(--bordo);margin-top:12px}
.teleCond div{background:var(--nero2);padding:10px 12px;min-width:0}
.teleCond div:last-child:nth-child(odd){grid-column:1/-1}
@media(min-width:600px){.teleCond div:last-child:nth-child(odd){grid-column:auto}}
.teleCond small{display:block;color:var(--grigio2);font-size:12px}
.teleCond b{display:block;font-size:17px}
.teleGiro{display:grid;grid-template-columns:minmax(0,1.6fr) auto minmax(48px,auto) minmax(64px,auto);align-items:baseline;gap:10px}
.teleGiro span:nth-child(n+2){text-align:right}
.teleBest{color:var(--verde);font-size:12.5px}
.teleNo{color:var(--rosso2);font-size:12.5px}
.teleSess{width:100%;background:none;border:0;border-bottom:1px solid var(--bordoTenue);color:inherit;font:inherit;text-align:left;cursor:pointer;align-items:center}
.teleSess:hover b{text-decoration:underline}
.teleSess > span{display:flex;flex-direction:column;gap:3px;min-width:0}
.teleSess .teleSessDx{align-items:flex-end;flex:none}
.teleSess .teleSessCond{flex:1;flex-direction:row;flex-wrap:wrap;align-items:center;gap:4px 10px;padding:0 18px;font-size:12.5px;line-height:1.4}
.teleTipo{font-style:normal;font-size:11.5px;font-weight:700;letter-spacing:.02em;padding:3px 8px;border-radius:3px;border:1px solid var(--bordoForte);color:var(--bianco);white-space:nowrap}
.teleTipo[data-tipo="Gara"]{border-color:var(--distr);color:var(--distr2)}
.teleTipo[data-tipo="Qualifica"]{border-color:var(--viola);color:var(--viola)}
.teleSess{flex-wrap:wrap}
.teleSess > .teleSessIx{flex:1 1 100%;padding-top:10px;flex-direction:row;align-items:flex-end;gap:12px}
.teleSessIx .teleIx{flex:1}
.teleSimbolo{margin-left:auto;flex:none;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:6px;border:1px solid var(--bordo)}
.teleSimbolo[data-tipo="veloce"]{color:var(--verde);background:var(--verdeSoft);border-color:var(--verde)}
.teleSimbolo[data-tipo="media"]{color:var(--grigio2)}
.teleSimbolo[data-tipo="lenta"]{color:#E8B931;background:rgba(232,185,49,.12);border-color:#E8B931}
.teleSimbolo[data-tipo="acqua"]{color:#4FA3E0;background:rgba(79,163,224,.12);border-color:#4FA3E0}
.coachAi .aiNumeri{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:1px;background:var(--bordo);border:1px solid var(--bordo);margin-bottom:14px}
.coachAi .aiNumeri div{background:var(--nero2);padding:10px 12px;min-width:0}
.coachAi .aiNumeri small{display:block;color:var(--grigio2);font-size:12px}
.coachAi .aiNumeri b{display:block;font-size:17px}
.aiSintesi{font-size:15px;line-height:1.55;margin:0 0 12px}
.aiPunto,.aiCompito{border-top:1px solid var(--bordoTenue);padding:10px 0;display:flex;flex-direction:column;gap:6px}
.aiPunto p{margin:0;font-size:14px;line-height:1.5}
.aiPuntoTesta{display:flex;justify-content:space-between;align-items:baseline;gap:12px}
.aiPuntoTesta>b{min-width:0}
.aiEtichetta{margin:16px 0 4px;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--grigio2)}
.aiEsito{flex-shrink:0;font-size:11.5px;font-weight:700;padding:3px 8px;border-radius:3px;white-space:nowrap;border:1px solid var(--bordoForte);color:var(--grigio2)}
.aiEsito[data-esito="fatto"]{color:var(--verde);border-color:var(--verde);background:var(--verdeSoft)}
.aiEsito[data-esito="da_lavorare"]{color:#E8B931;border-color:#E8B931}
.aiEsercizio{margin:14px 0 4px;padding:12px 14px;border:1px solid var(--viola);border-radius:6px;background:rgba(176,139,255,.07)}
.aiEsercizio small{display:block;font-size:12px;color:var(--viola);font-weight:700;letter-spacing:.04em;text-transform:uppercase}
.aiEsercizio b{display:block;margin:4px 0}
.aiEsercizio p{margin:0;font-size:14px;line-height:1.5}
.aiChat{margin-top:8px}
.aiMsg{padding:10px 12px;border-radius:8px;margin:8px 0;font-size:14px;line-height:1.5;max-width:88%;white-space:pre-wrap}
.aiMsg[data-ruolo="pilota"]{margin-left:auto;background:rgba(176,139,255,.14);border:1px solid rgba(176,139,255,.35)}
.aiMsg[data-ruolo="ai"]{background:var(--nero2);border:1px solid var(--bordo)}
.aiSuggerimenti{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}
.aiSuggerimenti .b{font-size:13px;padding:7px 12px}
.aiScrivi{display:flex;gap:8px;align-items:flex-end;margin-top:8px}
.aiScrivi textarea{flex:1;min-width:0;min-height:48px;font-size:16px;font-family:var(--fT);background:var(--nero);border:1px solid var(--bordoForte);color:var(--bianco);padding:10px 12px;border-radius:2px;resize:vertical;line-height:1.4}
.misuraCompito{margin:6px 0 10px}
.misuraRiga{display:grid;grid-template-columns:1fr 1fr;gap:10px}
@media (max-width:600px){.misuraRiga{grid-template-columns:1fr}.aiMsg{max-width:100%}}
.compitoMisura{display:block;font-size:12.5px;margin-top:3px}
.teleIx{display:flex;flex-direction:column;gap:6px;max-width:520px;font-size:12.5px;line-height:1.4}
.teleIxNota{color:var(--grigio2);font-size:12.5px}
.teleIxTesta{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.teleIxPct{margin-left:auto;font-size:15px}
.teleIxBadge{font-style:normal;font-size:11px;font-weight:800;letter-spacing:.04em;padding:3px 7px;border-radius:3px;white-space:nowrap}
.teleIxBadge[data-v="1"]{color:var(--verde);background:var(--verdeSoft);border:1px solid var(--verde)}
.teleIxBadge[data-v="0"]{color:var(--grigio2);border:1px solid var(--bordoForte)}
.teleIxBarra{display:block;height:6px;border-radius:3px;background:var(--bordo);overflow:hidden}
.teleIxBarra i{display:block;height:100%;border-radius:3px;background:var(--grigio2)}
.teleIxBarra i[data-v="2"]{background:var(--verde)}
.teleIxBarra i[data-v="1"]{background:#E8B931}
.teleIx[data-esteso="1"]{max-width:none;font-size:13.5px}
.tele-voce{padding-top:8px;padding-bottom:8px;justify-content:space-between;gap:12px}
@media (max-width:700px){.teleIx{max-width:none}.teleSess > .teleSessIx{order:4}}
@media (max-width:700px){.teleSess{flex-wrap:wrap}.teleSess .teleSessCond{order:3;flex:1 1 100%;padding:6px 0 0}}
.teleScelta{display:flex;flex-direction:column;gap:6px;margin-bottom:12px}
.teleScelta > span{font-size:12.5px}
.teleScelta .filtriNote{flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px;-webkit-overflow-scrolling:touch;scrollbar-width:thin}
.teleScelta .filtriNote button{flex:none;white-space:nowrap;font-variant-numeric:tabular-nums}
.teleCurve small{display:block;font-size:11px;margin-top:1px}
[data-delta="perde"]{color:var(--distr2)}
[data-delta="guadagna"]{color:var(--verde)}
.teleRiass{display:flex;flex-wrap:wrap;gap:6px 18px;align-items:baseline;margin:4px 0 14px;font-size:14px}
.teleRiass b{font-size:16px;margin-left:4px}
.teleTrSel,.teleTrRif{display:inline-block;width:16px;height:4px;border-radius:2px;margin-right:6px;vertical-align:middle;background:var(--cSel,var(--viola))}
.teleTrRif{background:var(--cRif,var(--grigio))}
.colonna.teleLargo{max-width:1600px}
.teleTendine{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:flex-end;margin-bottom:12px}
.teleTendina{display:flex;flex-direction:column;gap:5px;min-width:0;flex:1 1 220px;max-width:360px}
.teleTendina > span{font-size:12.5px;color:var(--grigio2)}
.teleTendina select{-webkit-appearance:none;appearance:none;width:100%;min-height:44px;padding:10px 36px 10px 12px;font:inherit;font-size:16px;font-variant-numeric:tabular-nums;color:var(--bianco);background:var(--nero) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' fill='none' stroke='%23A3AAB4' stroke-width='2'/%3E%3C/svg%3E") no-repeat right 12px center;border:1px solid var(--bordoForte);border-radius:4px;cursor:pointer}
.teleTendina select:focus{outline:none;border-color:var(--grigio)}
.teleTendine .teleRiass{margin:0;align-self:center;padding-top:16px}
.teleBarra{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:2px 0 8px}
.teleBarraSpazio{flex:1}
.teleAnalizza{flex:0 0 auto;max-width:240px;gap:3px}
.teleAnalizza select{min-height:46px;padding-top:8px;padding-bottom:8px}
@media (max-width:700px){.teleAnalizza{flex:1 1 100%;max-width:none}}
.teleBarra > .teleCurve{flex:1 1 340px;min-width:0;flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px;-webkit-overflow-scrolling:touch;scrollbar-width:thin}
.teleBarra > .teleCurve button{flex:none;white-space:nowrap;font-variant-numeric:tabular-nums}
.teleBtn,.teleColori > summary{background:none;border:1px solid var(--bordoForte);color:var(--bianco);font:inherit;font-size:13.5px;padding:8px 12px;border-radius:4px;min-height:40px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;font-variant-numeric:tabular-nums}
.teleBtn:hover,.teleColori > summary:hover{border-color:var(--grigio)}
.teleBtnOn{border-color:var(--cSel,var(--viola));background:var(--violaSoft)}
.teleColori{position:relative}
.teleColori > summary{list-style:none}
.teleColori > summary::-webkit-details-marker{display:none}
.teleColori[open] > summary{border-color:var(--grigio)}
.teleColPan{position:absolute;right:0;top:calc(100% + 6px);z-index:30;background:var(--nero2);border:1px solid var(--bordoForte);border-radius:4px;padding:12px;width:min(320px,calc(100vw - 40px));display:grid;gap:14px;box-shadow:0 8px 24px rgba(0,0,0,.5)}
@media (max-width:700px){.teleColPan{position:fixed;left:12px;right:12px;top:auto;bottom:calc(12px + env(safe-area-inset-bottom));width:auto;z-index:2100}}
.teleColRiga > span{display:block;font-size:13px;margin-bottom:8px}
.teleColRiga > div{display:flex;flex-wrap:wrap;gap:8px}
.teleColRiga button{width:28px;height:28px;border-radius:50%;border:2px solid var(--nero2);padding:0;cursor:pointer}
.teleColRiga button[data-on="1"]{outline:2px solid var(--bianco);outline-offset:1px}
.telePieno{position:fixed;inset:0;z-index:2000;margin:0;border:0;border-radius:0;overflow:auto;-webkit-overflow-scrolling:touch;background:var(--nero);padding:12px max(16px,env(safe-area-inset-right)) calc(16px + env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left))}
.telePieno .teleTendine,.telePieno .teleScelta{margin-bottom:8px}
.teleNomeCurva{display:block;color:var(--grigio);font-size:12px;font-weight:400;white-space:nowrap}
.teleTracce{width:100%;margin-top:4px;user-select:none;-webkit-user-select:none}
.teleTracce svg,.teleMappa svg{overflow:visible}
.teleEt{fill:var(--grigio);font-size:13px;font-weight:600}
.teleEtCurva{fill:var(--bianco);font-size:12.5px;font-weight:700}
.teleCurvaLinea{stroke:var(--bordoTenue);stroke-width:1;stroke-dasharray:2 4}
.teleArea{fill:rgba(233,235,238,.12);stroke:var(--grigio);stroke-width:1}
.teleVal{font-size:14px;font-weight:700;fill:var(--bianco);font-variant-numeric:tabular-nums}
.teleValRif{fill:var(--grigio)}
.teleValPtSel{fill:var(--cSel,var(--viola))}
.teleValPtRif{fill:var(--cRif,var(--grigio))}
.teleAsse{stroke:var(--bordoForte);stroke-width:1}
.teleFondo{fill:rgba(233,235,238,.025)}
.teleGriglia{stroke:rgba(233,235,238,.09);stroke-width:1}
.teleScala{fill:var(--grigio2);font-size:11px;font-variant-numeric:tabular-nums}
.teleZero{stroke:var(--bordoForte);stroke-width:1;stroke-dasharray:3 3}
.teleSel{fill:none;stroke:var(--cSel,var(--viola));stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.teleRif{fill:none;stroke:var(--cRif,var(--grigio));stroke-width:1.5;stroke-linejoin:round;opacity:.85}
.teleDelta{fill:none;stroke:var(--bianco);stroke-width:2;stroke-linejoin:round}
.teleTenue{fill:none;stroke:var(--bordoForte);stroke-width:2}
.teleSpesso{stroke-width:4}
.teleCursore{stroke:var(--bianco);stroke-width:1;opacity:.7}
.teleMappa{width:100%;margin:12px 0 4px;border:1px solid var(--bordoTenue);border-radius:4px;background:var(--nero)}
.teleCurvaPt{fill:var(--nero2);stroke:var(--bordoForte);stroke-width:1}
.teleCurvaPt[data-on="1"]{stroke:var(--cSel,var(--viola));stroke-width:2}
.teleCurvaN{fill:var(--bianco);font-size:10.5px;font-weight:700}
.teleCursPt{fill:var(--bianco);stroke:var(--nero);stroke-width:2}
.teleCursPtRif{fill:var(--cRif,var(--grigio));stroke:var(--nero);stroke-width:1.5}
.teleAreaSel{fill:var(--cSel,var(--viola));opacity:.16}
.teleAbsArea{fill:#FF8A3D;opacity:.55}
.teleTcArea{fill:#3CC8E6;opacity:.55}
.teleAbsLinea{fill:none;stroke:#FF8A3D;stroke-width:3;stroke-linejoin:round;stroke-linecap:round}
.teleTcLinea{fill:none;stroke:#3CC8E6;stroke-width:3;stroke-linejoin:round;stroke-linecap:round}
.teleMappaSeg{stroke-width:4}
.teleMappaRif{stroke-dasharray:5 4}
.teleAsfalto{fill:none;stroke:rgba(233,235,238,.07);stroke-linejoin:round;stroke-linecap:round}
.teleVista{display:grid;grid-template-columns:minmax(0,1fr) 300px;grid-template-areas:"lett mappa" "graf mappa";gap:10px 16px;align-items:start;margin-top:6px}
.teleVLett{grid-area:lett;min-width:0}
.teleVMappa{grid-area:mappa;min-width:0;position:sticky;top:12px}
.teleVGrafici{grid-area:graf;min-width:0}
@media (max-width:719px){.teleVista{grid-template-columns:minmax(0,1fr) 124px;grid-template-areas:"lett mappa" "graf graf";gap:8px 10px}.teleVMappa{position:static}}
.teleMappaBox .teleMappa{margin:0;position:relative}
.teleIngrandisci{position:absolute;right:6px;bottom:6px;background:rgba(20,22,26,.85);border:1px solid var(--bordoForte);color:var(--bianco);font:inherit;font-size:12.5px;padding:6px 9px;border-radius:4px;min-height:32px;min-width:32px;cursor:pointer}
.teleIngrandisci:hover{border-color:var(--grigio)}
.teleVento{display:flex;gap:8px;align-items:center;margin-top:6px;font-size:12.5px;line-height:1.3}
.teleVento > div{display:flex;flex-direction:column;min-width:0}
.teleVento b{font-weight:700;font-variant-numeric:tabular-nums}
.teleVento span{color:var(--grigio)}
.teleVento .teleVentoQui{color:var(--bianco)}
.teleVento svg{flex:none}
.teleVentoCerchio{fill:var(--nero2);stroke:var(--bordoForte);stroke-width:1}
.teleVentoN{fill:var(--grigio);font-size:7.5px;font-weight:700}
.teleVentoFreccia{fill:none;stroke:#5AB8FF;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.teleLettura{display:flex;flex-wrap:wrap;gap:8px 24px;align-items:center;border:1px solid var(--bordoTenue);border-radius:4px;padding:10px 12px;background:var(--nero)}
.teleLDove{flex:1 1 100%;display:flex;justify-content:space-between;gap:10px;font-size:13px}
.teleLDove b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.teleLDove span{color:var(--grigio)}
.teleLVel{display:flex;flex-direction:column}
.teleLVel b{font-size:28px;line-height:1.05}
.teleLVel small{font-size:13px;color:var(--grigio)}
.teleLRif{font-size:12.5px;color:var(--grigio)}
.teleLCelle{display:flex;gap:16px}
.teleLCelle > div,.teleLPedali > div{display:flex;flex-direction:column;gap:1px}
.teleLCelle small,.teleLPedali small{font-size:11.5px;color:var(--grigio2)}
.teleLCelle b{font-size:18px}
.teleLPedali{display:grid;gap:6px;flex:1 1 220px;min-width:170px;max-width:380px}
.teleLPedali > div{display:grid;grid-template-columns:42px minmax(40px,1fr) 40px;align-items:center;gap:6px}
.teleLPedali b{font-size:13px;text-align:right}
.teleLBarra{position:relative;height:8px;border-radius:4px;background:rgba(233,235,238,.08);overflow:hidden}
.teleLBarra i{position:absolute;left:0;top:0;bottom:0;border-radius:4px}
.teleLGas{background:var(--verde)}
.teleLFreno{background:var(--distr2)}
.teleLBarra .teleLBarraRif{width:2px;background:var(--bianco);opacity:.7;border-radius:0}
.teleLSpie{display:flex;gap:6px;margin-left:auto}
/* Safari: i blocchi del riquadro non devono restringersi sotto il loro testo
   (altrimenti "Marcia", "Delta", "Gas" e le spie si sovrappongono): vanno a capo */
.teleLVel,.teleLCelle,.teleLCelle > div,.teleLSpie,.teleSpia{flex:0 0 auto;min-width:max-content}
.teleLVel b,.teleLVel small,.teleLRif,.teleLCelle small,.teleLCelle b,.teleLPedali small,.teleLPedali b{white-space:nowrap}
.teleSpia{font-size:11.5px;font-weight:800;letter-spacing:.04em;padding:4px 7px;border-radius:3px;border:1px solid var(--bordoForte);color:var(--grigio2)}
.teleSpia[data-tipo="abs"][data-on="1"]{background:#FF8A3D;border-color:#FF8A3D;color:#14161A}
.teleSpia[data-tipo="tc"][data-on="1"]{background:#3CC8E6;border-color:#3CC8E6;color:#14161A}
@media (max-width:719px){
  .teleLettura{gap:6px 14px;padding:8px 9px}
  .teleLSpie{margin-left:0}
  .teleLDove{font-size:12px;flex-wrap:wrap;gap:0 8px}
  .teleLVel{flex-direction:row;flex-wrap:wrap;align-items:baseline;gap:0 8px}
  .teleLVel b{font-size:24px}
  .teleLCelle{gap:14px}
  .teleLCelle b{font-size:16px}
  .teleLPedali > div{grid-template-columns:36px minmax(20px,1fr) auto}
  .teleLPedali{min-width:0;flex-basis:100%}
  .teleLCelle{min-width:0;flex-wrap:wrap;row-gap:4px}
  .teleLVel{min-width:0;flex:1 1 100%}
  .teleVento{font-size:11.5px;gap:6px}
}
.teleLetturaPiccola{gap:6px 16px;background:rgba(20,22,26,.9);justify-content:space-between}
.teleLetturaPiccola .teleLPedali{flex-basis:100%;max-width:none}
@media (max-width:719px){.teleLetturaPiccola .teleLPedali{grid-template-columns:1fr 1fr;gap:10px}.teleLetturaPiccola .teleLVel{flex-direction:column}}
.teleOpz{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;margin:0 0 6px}
.teleTog{background:none;border:1px solid var(--bordoForte);color:var(--bianco);font:inherit;font-size:13px;padding:6px 10px;border-radius:999px;min-height:36px;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.teleTog[aria-pressed="false"]{opacity:.5}
.teleTog .teleTrRif,.teleTog .teleTrSel{margin-right:0}
.teleSegAbs,.teleSegTc{display:inline-block;width:14px;height:4px;border-radius:2px;background:#FF8A3D}
.teleSegTc{background:#3CC8E6}
.teleUnita{display:inline-flex;border:1px solid var(--bordoForte);border-radius:999px;overflow:hidden}
.teleUnita button{background:none;border:0;color:var(--grigio);font:inherit;font-size:13px;padding:6px 11px;min-height:36px;cursor:pointer}
.teleUnita button[aria-pressed="true"]{background:var(--violaSoft);color:var(--bianco);font-weight:700}
.teleDaA{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--grigio)}
.teleDaA label{display:inline-flex;align-items:center;gap:5px}
.teleDaA input{width:66px;min-height:36px;padding:6px 8px;font:inherit;font-size:16px;font-variant-numeric:tabular-nums;color:var(--bianco);background:var(--nero);border:1px solid var(--bordoForte);border-radius:4px}
.teleDaA .teleBtn{min-height:36px;padding:6px 12px}
.teleTrattoNota{margin:0 0 4px}
.teleMappaGrande{position:fixed;inset:0;z-index:2200;background:var(--nero);display:flex;flex-direction:column;padding:max(10px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) calc(10px + env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));gap:8px}
.teleMGTesta{display:flex;justify-content:space-between;align-items:center;gap:10px}
.teleMGArea{position:relative;flex:1;min-height:0;border:1px solid var(--bordoTenue);border-radius:4px;overflow:hidden;cursor:grab}
.teleMGZoom{position:absolute;left:10px;top:10px;display:flex;gap:6px;align-items:center;background:rgba(20,22,26,.85);padding:5px;border-radius:6px}
.teleMGZoom .teleBtn{min-width:40px;justify-content:center;font-size:16px}
.teleMGZoom .teleBtn:disabled{opacity:.4;cursor:default}
.teleMGZoom > span{min-width:34px;text-align:center;font-size:13px}
.teleMGLettura{position:absolute;right:10px;top:10px;width:min(300px,calc(100% - 20px));display:grid;gap:6px}
.teleMGLettura .teleVento{background:rgba(20,22,26,.9);border:1px solid var(--bordoTenue);border-radius:4px;padding:6px 8px;margin:0}
@media (max-width:719px){.teleMGLettura{top:auto;bottom:10px;left:10px;right:10px;width:auto}.teleMGLettura .teleVento{display:none}}
.teleMGPiede{display:flex;gap:10px;align-items:center}
.teleMGPiede input[type=range]{flex:1;min-width:0;accent-color:var(--cSel,var(--viola))}
.teleMGMetri{min-width:70px;text-align:right;font-size:13px}
.teleTab{margin-top:14px;overflow-x:auto;padding:12px}
.teleTab table{width:100%;border-collapse:collapse;font-size:13.5px}
.teleTab th,.teleTab td{text-align:left;padding:8px 8px;border-bottom:1px solid var(--bordoTenue);vertical-align:top}
.teleTab thead th{color:var(--grigio2);font-weight:500;font-size:12.5px;white-space:nowrap}
.teleTab tbody th{font-weight:600}
.teleTab td{white-space:nowrap}
.teleTab td small{display:block;color:var(--grigio);font-size:12px;font-weight:400}
@media (max-width:600px){
  .teleTab{padding:6px 12px}
  .teleTab table,.teleTab thead,.teleTab tbody{display:block}
  .teleTab tr{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-bottom:1px solid var(--bordoTenue);padding:8px 0;column-gap:8px}
  .teleTab tr > :first-child{grid-column:1/-1;padding-bottom:4px}
  .teleTab tbody tr:not(:has(td:nth-of-type(2))){grid-template-columns:minmax(0,1fr)}
  .teleTab th,.teleTab td{border:0;padding:2px 0;white-space:normal}
  .teleTab thead tr > :first-child{font-size:14px;color:var(--bianco);font-weight:700}
}
.teleTot th,.teleTot td{font-weight:700}
.teleMicroTesta{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:flex-end;margin-bottom:12px}
.teleMicroBarra{display:block;width:100%;height:30px;margin-bottom:12px}
.teleMicroSu{stroke:var(--bianco);stroke-width:2px;vector-effect:non-scaling-stroke}
.teleMicroEt{position:relative;height:18px;margin:-8px 0 10px;font-size:12px;font-weight:700;color:var(--grigio)}
.teleMicroEt span{position:absolute;transform:translateX(-50%)}
.teleMicroTab{overflow-x:auto;max-height:520px;overflow-y:auto;border-top:1px solid var(--bordoTenue)}
.teleMicroTab table{width:100%;border-collapse:collapse;font-size:14px}
.teleMicroTab th,.teleMicroTab td{text-align:right;padding:7px 10px;border-bottom:1px solid var(--bordoTenue);white-space:nowrap;vertical-align:top}
.teleMicroTab th:first-child{text-align:left}
.teleMicroTab thead th{position:sticky;top:0;background:var(--nero2);color:var(--grigio2);font-weight:500;font-size:12.5px;z-index:1}
.teleMicroTab tbody th{font-weight:700}
.teleMicroTab small{display:block;color:var(--grigio2);font-size:11.5px;font-weight:400}
.teleMicroTab tbody tr{cursor:pointer}
.teleMicroTab tbody tr:hover,.teleMicroTab tr[data-su="1"]{background:rgba(233,235,238,.05)}
.teleMicroTab td[data-best="1"]{color:var(--viola);font-weight:700}
.teleSchede{display:flex;gap:0;margin:14px 0 4px;border-bottom:1px solid var(--bordo)}
.teleSchede button{flex:0 0 auto;padding:10px 18px;min-height:44px;background:none;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;color:var(--grigio);font:inherit;font-weight:600;cursor:pointer}
.teleSchede button[data-on="1"]{color:var(--bianco);border-bottom-color:var(--cSel,var(--viola))}
@media (max-width:520px){.teleSchede button{flex:1 1 0;padding:10px 6px}}
.teleGuidaBox{margin:18px 0 6px;padding-top:14px;border-top:1px solid var(--bordoTenue)}
.teleGuidaBox h3{margin:0 0 4px;font-size:16px}
.teleGuidaBox > .nota{margin-top:0}
.teleCerchio{display:flex;flex-wrap:wrap;gap:18px;align-items:flex-start}
.teleGrigliaForte{stroke:rgba(233,235,238,.2)}
.telePuntoSel{fill:var(--cSel,var(--viola));opacity:.45}
.telePuntoRif{fill:var(--cRif,var(--grigio));opacity:.35}
.telePiccoSel{fill:var(--cSel,var(--viola));stroke:var(--nero2);stroke-width:2}
.telePiccoRif{fill:var(--cRif,var(--grigio));stroke:var(--nero2);stroke-width:2}
.teleMini{border-collapse:collapse;font-size:14px;flex:1 1 220px;max-width:520px;min-width:0}
@media (max-width:520px){.teleMini{font-size:13px}.teleMini th,.teleMini td{padding:7px 5px}.teleMini .teleTrSel,.teleMini .teleTrRif{width:10px;margin-right:4px}}
.teleMini th,.teleMini td{padding:7px 10px;border-bottom:1px solid var(--bordoTenue);text-align:right;white-space:nowrap}
.teleMini th:first-child{text-align:left;font-weight:500;color:var(--grigio)}
.teleMini thead th{color:var(--grigio2);font-weight:500;font-size:12.5px}
.teleFrenate{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}
.teleFrenata{background:var(--nero2);border:1px solid var(--bordoTenue);border-radius:4px;padding:8px 10px}
.teleFrenataTesta{font-size:14px;margin-bottom:4px}
.teleFrenataTesta .nn{color:var(--grigio2);font-size:12.5px}
.teleFrenataDati{display:flex;flex-direction:column;gap:2px;font-size:12.5px;color:var(--grigio)}
.teleBarre{display:flex;flex-direction:column;gap:8px}
.teleBarraRiga{display:grid;grid-template-columns:56px 1fr;gap:10px;align-items:center;font-size:13px}
.teleBarraRiga > div{display:grid;grid-template-columns:1fr 34px;gap:2px 8px;align-items:center}
.teleBarraRiga span{display:block;height:9px;border-radius:0 4px 4px 0;min-width:2px}
.teleBarraRiga em{font-style:normal;color:var(--grigio);font-size:12px;text-align:right}
.teleBarraSel{background:var(--cSel,var(--viola))}
.teleBarraRif{background:var(--cRif,var(--grigio))}
.teleLegenda{display:flex;gap:16px;flex-wrap:wrap;margin-top:10px;font-size:13px;color:var(--grigio)}
.teleIdeale{stroke:var(--cSel,var(--viola));stroke-width:1;stroke-dasharray:5 4}
.telePuntoGiro{fill:var(--grigio);stroke:var(--nero2);stroke-width:2}
.telePuntoGiroNo{fill:var(--nero2);stroke:var(--grigio);stroke-width:1.5}
.telePuntoGiro[data-mig="1"]{fill:var(--verde)}
.teleGomme{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;max-width:620px}
.teleGomma{background:var(--nero2);border:1px solid var(--bordoTenue);border-radius:4px;padding:10px 12px;display:flex;flex-direction:column;gap:6px;min-width:0}
.teleGomma > b{font-size:13.5px}
.teleGomma small{color:var(--grigio2);font-size:12px}
.teleGommaRiga{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px}
.teleGommaT{display:flex;gap:2px}
.teleGommaT span{width:38px;padding:6px 0;text-align:center;color:#fff;font-weight:700;font-size:13px;border-radius:3px;text-shadow:0 1px 1px rgba(0,0,0,.35)}
@media (max-width:520px){.teleGommaT span{width:30px;font-size:12px}.teleGomme{gap:8px}.teleGomma{padding:8px}}
.teleCorto{display:none}
.benvenuto{padding-bottom:40px}
.benvenutoLead{font-size:16px;line-height:1.6;color:var(--grigio);margin:0 0 18px;max-width:640px}
.benvenutoGriglia{display:grid;gap:12px;margin-top:8px}
@media(min-width:760px){.benvenutoGriglia{grid-template-columns:1fr 1fr}}
.benvenutoGriglia .h3{font-size:17px;margin:0 0 10px}
.benvenutoVoci{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.benvenutoVoci li{position:relative;padding-left:22px;font-size:14.5px;line-height:1.5;color:var(--grigio)}
.benvenutoVoci li::before{content:"";position:absolute;left:2px;top:.5em;width:8px;height:8px;border-radius:2px;background:var(--bordoForte)}
.benvenutoVoci.si li{color:var(--bianco)}
.benvenutoVoci.si li::before{background:var(--verde)}
.teleAbb{max-width:620px}
.teleAbbPrezzo{display:flex;align-items:baseline;gap:8px;margin-bottom:10px}
.teleAbbPrezzo b{font-size:40px;line-height:1;color:var(--bianco)}
.teleAbbPrezzo span{color:var(--grigio)}
.teleAbbVoci{list-style:none;margin:8px 0 18px;padding:0;display:flex;flex-direction:column;gap:10px}
.teleAbbVoci li{display:flex;flex-direction:column;gap:2px;padding-left:16px;border-left:2px solid var(--cSel,var(--viola))}
.teleAbbVoci b{font-size:14.5px}
.teleAbbVoci span{color:var(--grigio);font-size:13.5px;line-height:1.5}
@media (max-width:520px){
  .teleMicroTab th,.teleMicroTab td{padding:7px 4px;font-size:12.5px}
  .teleMicroTab thead .teleTrSel,.teleMicroTab thead .teleTrRif{width:10px;margin-right:4px}
  .teleMicroTab .teleLungo{display:none}
  .teleMicroTab .teleCorto{display:inline}
}
@media (max-width:520px){.teleTab th,.teleTab td{padding:7px 5px;font-size:12.5px}}
.teleLivePt{display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--distr);margin-right:8px;vertical-align:middle;box-shadow:0 0 0 0 rgba(239,90,82,.5);animation:telePulsa 1.6s infinite}
.teleLivePt.ferma{background:var(--grigio2);animation:none}
@keyframes telePulsa{0%{box-shadow:0 0 0 0 rgba(239,90,82,.5)}70%{box-shadow:0 0 0 8px rgba(239,90,82,0)}100%{box-shadow:0 0 0 0 rgba(239,90,82,0)}}
.teleInDiretta{display:flex;align-items:center;gap:6px;width:100%;margin:0 0 14px;padding:14px 16px;background:var(--distrSoft);border:1px solid var(--distr);border-radius:4px;color:var(--bianco);font:inherit;text-align:left;cursor:pointer}
.teleInDiretta > span:first-of-type{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0}
.teleInDiretta small{color:var(--grigio);font-size:12.5px}
.teleGuarda{font-weight:700;white-space:nowrap}
.teleOra{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1px;background:var(--bordo);border:1px solid var(--bordo);margin:4px 0 12px}
.teleOra div{background:var(--nero2);padding:10px 12px;min-width:0}
.teleOra small{display:block;color:var(--grigio2);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.teleOra b{display:block;font-size:26px;line-height:1.15}
.telePedali{display:grid;grid-template-columns:auto 1fr;align-items:center;gap:6px 10px;font-size:12.5px;color:var(--grigio2)}
.telePedali i{display:block;height:8px;background:var(--nero);border:1px solid var(--bordoTenue);border-radius:2px;overflow:hidden}
.telePedali b{display:block;height:100%;transition:width .3s}
.telePedali b.g{background:var(--verde)}
.telePedali b.f{background:var(--distr)}
@media (max-width:520px){.teleOra{grid-template-columns:repeat(2,minmax(0,1fr))}.teleOra b{font-size:22px}}
@media (prefers-reduced-motion:reduce){.teleLivePt{animation:none}.telePedali b{transition:none}}
@media (max-width:520px){.teleGiro{grid-template-columns:minmax(0,1fr) auto auto}.teleGiro span:nth-child(4){display:none}}

@media (prefers-reduced-motion:reduce){.crd *{transition:none!important}}
`;

/* -------------------------------- componenti -------------------------------- */

/* Identita: il marchio e' anonimo, quindi niente volti di default. Ogni
   coach e ogni pilota e' una TARGA col suo numero di gara; il filo a
   sinistra dice la categoria (GT coperte / monoposto scoperte). Se la
   persona carica una sua foto (Profilo coach, Scheda Pilota) la foto
   prende il posto della targa, con la stessa sagoma e lo stesso ingombro. */
const numeroDa = (nome = "") => String([...nome].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 89, 7) + 10);
/* euro con due decimali nella lingua del sito (importo in euro, non in centesimi) */
const eur2 = (n) => Number(n).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// colori della banda accanto al numero, scelti da pilota e coach nel profilo.
// Tutti leggibili sul fondo scuro e distinti fra loro; senza una scelta la banda
// resta quella della categoria (blu ruote coperte, arancio monoposto).
const BANDE = [
  { k: "#3B7BF0", l: "Blu" }, { k: "#E8862E", l: "Arancio" }, { k: "#EF5A52", l: "Rosso" },
  { k: "#4CC98A", l: "Verde" }, { k: "#F2C84B", l: "Giallo" }, { k: "#B08BFF", l: "Viola" },
  { k: "#2EC4C9", l: "Turchese" }, { k: "#FF6FB5", l: "Rosa" }, { k: "#E9EBEE", l: "Bianco" },
  { k: "#8A939E", l: "Grigio" },
];

function Identita({ numero, foto = null, cat = "coperte", nome = "", taglia = "md", banda = "" }) {
  const n = numero || numeroDa(nome);
  if (foto) return <img className="idFoto" data-taglia={taglia} src={foto} alt={nome ? t("Foto di {0}", nome) : ""} />;
  return (
    <span className="targa mn" data-taglia={taglia} data-cat={cat === "scoperte" ? "f" : "gt"}
          style={anyOf(banda ? { "--banda": banda } : undefined)}
          aria-label={nome ? t("{0}, numero {1}", nome, n) : t("Numero {0}", n)}>{tr(n)}</span>
  );
}

/* Etichetta iRating accanto alla targa: licenza (colori iRacing), valore e
   "verificato" solo se arriva dall'account iRacing collegato. */
const COLORI_LICENZA = { R: "#B40800", D: "#FC8A27", C: "#FEEC04", B: "#00C702", A: "#0153DB", P: "#111" };
const migliaia = (n) => String(Math.round(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ({ en: ",", fr: "\u202f" }[linguaCorrente()] ?? "."));
function EtichettaIR({ ir, lic = "", verificato = false, taglia = "" }) {
  if (!ir) return null;
  return (
    <span className="irEt" data-v={verificato ? "1" : "0"} data-taglia={taglia} role="img"
          aria-label={t("iRating {0}, {1}", migliaia(ir), verificato ? t("verificato") : t("dichiarato"))}>
      {lic && <i style={{ background: COLORI_LICENZA[lic] || "#555", color: lic === "C" ? "#111" : "#fff" }} aria-hidden="true">{lic}</i>}
      <span aria-hidden="true">{migliaia(ir)}{" "}{t("iR")}</span>
      <small aria-hidden="true">{verificato ? `✓ ${t("verificato")}` : t("dichiarato")}</small>
    </span>
  );
}

const perSett = (ir, gg) => Math.round((ir / gg) * 7);

// funzione identità: il parametro senza annotazione di tipo torna utile per far
// leggere/scrivere a TS un oggetto reale in uno stato inizializzato con
// useState(null), senza `as`/generici — sintassi che romperebbe il parsing di
// Babel quando questo file gira nell'artifact (solo preset "react", niente TS)
const anyOf = (x) => x;

// riga opzione con checkbox — UNICO componente riusato per fasce orarie,
// obiettivi e ogni altra lista dentro un .checkgrid (Cerca, Scheda Pilota,
// Candidatura coach). Il testo e' avvolto in uno <span> apposta: e' quello
// a cui la CSS da' flex:1 1 auto + min-width:0, cosi' e' SEMPRE il testo a
// restringersi/andare a capo, mai la casella a stirarsi per riempire lo
// spazio — la stessa regola CSS `.checkgrid input,.checkgrid label>span`
// vale per ogni chiamante, presente o futuro, senza doverla ripetere.
/* Riga "🇮🇹 Italia · Coaching in italiano e inglese" su card e scheda coach */
function LingueCoach({ c, className = "ccsub" }) {
  if (!c?.naz && !(c?.lingue || []).length) return null;
  return (
    <span className={`${className} ccLingue`}>
      {c.naz && <><span aria-hidden="true">{bandiera(c.naz)}</span>{" "}{nomePaese(c.naz)}</>}
      {c.naz && (c.lingue || []).length > 0 && " · "}
      {(c.lingue || []).length > 0 && <>{t("Coaching in")}{" "}<b>{elencoLingue(c.lingue)}</b></>}
    </span>
  );
}

function ScegliPaese({ id, value, onChange }) {
  const paesi = [...PAESI].sort((a, b) => nomePaese(a).localeCompare(nomePaese(b)));
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{t("Seleziona…")}</option>
      {paesi.map((k) => <option key={k} value={k}>{bandiera(k)} {nomePaese(k)}</option>)}
    </select>
  );
}

function ScegliLingue({ id, value, onChange }) {
  const cambia = (k) => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]);
  return (
    <div className="checkgrid checkLista" id={id} role="group">
      {ordinaLingue().map((k) => (
        <OpzioneCheck key={k} checked={value.includes(k)} onChange={() => cambia(k)}>{nomeLingua(k)}</OpzioneCheck>
      ))}
    </div>
  );
}

/* Menu a tendina a scelta multipla per le vetture: si apre sotto il campo,
   gruppi per categoria (un tocco sul gruppo le prende o toglie tutte),
   ricerca per nome. Le vetture scelte restano visibili come chip. */
function ScegliVetture({ id, value, onChange }) {
  const [aperto, setAperto] = useState(false);
  const [cerca, setCerca] = useState("");
  const gruppi = gruppiDi("tutte");
  const conosciute = new Set(gruppi.flatMap(([, a]) => a));
  const extra = value.filter((v) => !conosciute.has(v)); // scritte a mano in passato: restano finché non le togli
  const cambia = (v) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  const q = cerca.trim().toLowerCase();
  const visibili = gruppi.map(([nome, auto]) => ({ nome, auto: auto.filter((a) => !q || a.toLowerCase().includes(q) || nome.toLowerCase().includes(q)) }))
    .filter((g) => g.auto.length);
  const gruppoTutto = (auto) => auto.every((a) => value.includes(a));
  const cambiaGruppo = (auto) => onChange(gruppoTutto(auto) ? value.filter((v) => !auto.includes(v)) : [...value, ...auto.filter((a) => !value.includes(a))]);
  return (
    <div className="multiVet">
      <button type="button" id={id} className="multiVetCampo" aria-expanded={aperto} onClick={() => setAperto(!aperto)}>
        <span>{value.length === 0 ? t("Scegli le vetture") : value.length === 1 ? tr(value[0]) : t("{0} vetture scelte", value.length)}</span>
        <span aria-hidden="true">{aperto ? "▴" : "▾"}</span>
      </button>
      {aperto && (
        <div className="multiVetPannello">
          <input type="search" placeholder={t("Cerca una vettura o una categoria")} value={cerca} onChange={(e) => setCerca(e.target.value)}
                 aria-label={t("Cerca una vettura o una categoria")} autoCorrect="off" autoCapitalize="off" />
          <div className="multiVetLista">
            {visibili.length === 0 && <p className="nota" style={{ margin: "8px 0" }}>{t("Nessuna vettura con questo nome.")}</p>}
            {visibili.map(({ nome, auto }) => (
              <div key={nome} className="multiVetGruppo">
                <button type="button" className="multiVetTesta" onClick={() => cambiaGruppo(auto)}>
                  <span>{tr(nome)}</span><span className="nn">{gruppoTutto(auto) ? t("Togli tutte") : t("Prendi tutte")}</span>
                </button>
                {auto.map((a) => <OpzioneCheck key={a} checked={value.includes(a)} onChange={() => cambia(a)}>{tr(a)}</OpzioneCheck>)}
              </div>
            ))}
          </div>
          <button type="button" className="b b-rosso" style={{ width: "100%", marginTop: 8 }} onClick={() => { setAperto(false); setCerca(""); }}>{t("Fatto")}</button>
        </div>
      )}
      {value.length > 0 && (
        <div className="chips" style={{ marginTop: 8 }}>
          {[...value.filter((v) => conosciute.has(v)), ...extra].map((v) => (
            <button type="button" className="chip" key={v} onClick={() => cambia(v)} aria-label={t("Togli {0}", tr(v))}>{tr(v)} ×</button>
          ))}
        </div>
      )}
    </div>
  );
}

function OpzioneCheck({ checked, disabled = false, onChange, children }) {
  return (
    <label className="opz">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={onChange} />
      <span>{children}</span>
    </label>
  );
}

/* ---- badge "Funziona su iRacing": logo vs testo, reversibile in un colpo ----
   L'uso del logo iRacing dipende da una verifica sui termini del marchio
   ancora in corso: finché non è chiusa, deve restare un interruttore, non
   una scelta cablata nel markup. Cambiando SOLO questa variabile si torna
   al badge testuale ovunque compare, senza toccare BadgeIRacing né i punti
   che lo usano — ed è per questo che il badge è un componente unico invece
   di essere ripetuto nei vari punti dove compare. anyOf() qui (come per lo
   useState(null) altrove) serve solo a evitare che TS blocchi il confronto
   qui sotto perché "logo" da solo verrebbe letto come tipo letterale. */
const MODALITA_BADGE = anyOf("testo"); // niente logo di iRacing: CORDA non è affiliata // 'logo' | 'testo'

// badge "Funziona su iRacing" — UNICO componente per ogni punto in cui il
// badge compare: cambiare MODALITA_BADGE qui sopra basta a tornare al
// testo ovunque, senza toccare i chiamanti. Il contenitore (.plat) e il
// suo ingombro restano identici nelle due modalità: cambia solo cosa c'è
// dentro. Non è un link: badge informativo, nessun onClick verso iRacing.
function BadgeIRacing() {
  if (MODALITA_BADGE === "testo")
    return <div className="plat"><i />{t("FUNZIONA SU iRACING")}</div>;
  // solo il logo, senza riquadro/testo intorno — richiesto esplicitamente:
  // non è più dentro .plat (niente bordo, sfondo o padding), resta solo lo
  // spazio sotto per non far toccare il logo al titolo. Il logo è bianco:
  // lo sfondo qui è sempre scuro (vedi .crd), quindi resta leggibile.
  return <img src={LOGO_IRACING_DATAURI} alt={t("Funziona su iRacing")} className="platLogoStandalone" />;
}

const fmtData = (iso) => {
  const s = new Date(iso + "T00:00:00").toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/* ---- forbice iRating coach ↔ allievo -----------------------------------
   Sotto i 3.000 iR dell'allievo il coach deve stare almeno il 50% sopra,
   oltre i 3.000 basta il 25%. In entrambi i casi un coach oltre il triplo
   dell'allievo è considerato troppo lontano per essere davvero utile. */

function iRAllievo(miaIr, mia) {
  const n = Number(miaIr);
  return n > 0 ? n : FASCE_MEDIO[mia];
}

// da iR verificato a fascia: stessi confini usati per etichettare FASCE
function fasciaDaIr(ir) {
  if (ir < 1500) return "b1";
  if (ir < 2500) return "b2";
  if (ir < 4000) return "b3";
  return "b4";
}

/* ---- portafoglio ore: da uno slot a una data vera --------------------
   Gli slot dei coach sono etichette tipo "Sab 30 · 10:30": solo giorno del
   mese e ora, senza mese/anno. Per calcolare la finestra di cancellazione
   (24 ore) serve una data reale, quindi si risale al mese corrente e, se
   quel giorno è già passato, al mese successivo — cosi' lo slot è sempre
   nel futuro, qualunque sia la data reale in cui gira la demo. Le
   prenotazioni del seed hanno invece data ISO + orario separati: si combinano
   direttamente, senza bisogno di indovinare nulla. */
function dataDaSlot(slot) {
  const m = slot.match(/(\d{1,2})\s*·\s*(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const giorno = Number(m[1]), ore = Number(m[2]), minuti = Number(m[3]);
  const ora = new Date();
  let d = new Date(ora.getFullYear(), ora.getMonth(), giorno, ore, minuti, 0, 0);
  if (d.getTime() <= ora.getTime()) d = new Date(ora.getFullYear(), ora.getMonth() + 1, giorno, ore, minuti, 0, 0);
  return d;
}

function quandoSessione(p) {
  if (p.orario.includes("·")) return dataDaSlot(p.orario);
  const d = new Date(`${p.data}T${p.orario}:00`);
  return isNaN(d.getTime()) ? null : d;
}

// ore di preavviso rispetto all'inizio della sessione: se non si riesce a
// calcolarla, meglio essere generosi (rimborso) che penalizzare per un dato
// mancante che non è colpa del pilota
function oreAllaSessione(p) {
  const q = quandoSessione(p);
  if (!q) return Infinity;
  return (q.getTime() - Date.now()) / 3600000;
}

/* ---- calendario di allocazione: helper puri, riusabili sia dalla vista
   griglia (desktop) sia dalla vista agenda (mobile) ---- */

// "2026-09-05" a partire da un oggetto Date, sempre in locale (mai UTC: a
// mezzanotte UTC potrebbe gia' essere il giorno dopo/prima in Europa)
function dataIso(d) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), g = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${g}`;
}

// lunedi' della settimana che contiene "d" — base per la vista a griglia
function lunediDellaSettimana(d) {
  const copia = new Date(d);
  const scarto = (copia.getDay() + 6) % 7; // getDay(): 0=domenica..6=sabato -> vogliamo 0=lunedi'
  copia.setDate(copia.getDate() - scarto);
  copia.setHours(0, 0, 0, 0);
  return copia;
}

// "d" spostato di n giorni (n negativo = indietro) — passo unico sia per la
// navigazione a settimana (±7) sia a giorno singolo (±1)
function addGiorni(d, n) {
  const copia = new Date(d);
  copia.setDate(copia.getDate() + n);
  return copia;
}

// e' nel passato? confronta lo slot pieno (giorno + ora), non solo il giorno
function slotPassato(giornoJs, ora) {
  const inizio = new Date(giornoJs);
  inizio.setHours(ora, 0, 0, 0);
  return inizio.getTime() <= Date.now();
}

// occupato da una prenotazione gia' allocata con questo coach? le sessioni
// svolte/cancellate/in contestazione non bloccano lo slot: quell'ora e' di
// nuovo (o non e' mai stata) impegnata
function slotOccupato(prenotazioni, coachId, giornoIso, oraLabel) {
  return prenotazioni.some((p) =>
    p.coachId === coachId && p.stato === "allocata" &&
    (p.orario === `${giornoIso} · ${oraLabel}` || (p.data === giornoIso && p.orario === oraLabel)));
}

// annotazione "ora locale del coach" solo se il suo fuso e' diverso da
// quello mostrato al pilota — differenza di sole ore intere (vedi FUSI_OFFSET)
function oraLocaleCoach(ora, fusoCoach, fusoPilota) {
  if (fusoCoach === fusoPilota) return null;
  const diff = (FUSI_OFFSET[fusoCoach] ?? 0) - (FUSI_OFFSET[fusoPilota] ?? 0);
  const oraCoach = ((ora + diff) % 24 + 24) % 24;
  return `${String(oraCoach).padStart(2, "0")}:00`;
}

function statoForbice(coachIr, allievoIr) {
  const soglia = allievoIr <= 3000 ? allievoIr * 1.5 : allievoIr * 1.25;
  const tetto = allievoIr * 3;
  if (coachIr > tetto) return "avviso";
  if (coachIr >= soglia) return "consigliato";
  return "neutro";
}

// almeno 3 allievi in quella fascia, con guadagno positivo: il dato reale
// batte sempre l'iRating grezzo e fa salire lo stato di un gradino
function storicoBuono(coach, fascia) {
  const d = coach.fasce[fascia];
  return !!d && d[2] >= 3 && d[0] > 0;
}

const SALE_DI_GRADINO = { avviso: "neutro", neutro: "consigliato", consigliato: "consigliato" };

function calcolaStato(coach, allievoIr, mia) {
  const base = statoForbice(coach.ir, allievoIr);
  return storicoBuono(coach, mia) ? SALE_DI_GRADINO[base] : base;
}

const STATO_LABEL = { consigliato: "Consigliato", neutro: "Neutro", avviso: "Avviso" };

// la fascia in cui il coach ha il ritmo settimanale migliore, con almeno 3
// allievi: è il dato che conta di più, anche contro la sua dichiarazione
function migliorFascia(coach) {
  const candidate = FASCE
    .filter((fa) => coach.fasce[fa.k] && coach.fasce[fa.k][2] >= 3)
    .map((fa) => ({ k: fa.k, ritmo: perSett(coach.fasce[fa.k][0], coach.fasce[fa.k][1]) }));
  if (candidate.length === 0) return null;
  return candidate.reduce((a, b) => (b.ritmo > a.ritmo ? b : a)).k;
}

function fraseDichiarazione(coach) {
  const dichiarata = FASCE_FRASE[coach.fasciaDichiarata];
  const migliore = migliorFascia(coach);
  if (!migliore)
    return t("Dichiara di rivolgersi a piloti {0}, ma non ha ancora abbastanza allievi tracciati per confermarlo.", dichiarata);
  if (migliore === coach.fasciaDichiarata)
    return t("Dichiara di rivolgersi a piloti {0} — e i dati lo confermano.", dichiarata);
  return t("Dichiara di rivolgersi a piloti {0}, ma i risultati migliori li ottiene con piloti {1}.", dichiarata, FASCE_FRASE[migliore]);
}

/* Video di sfondo che parte anche su iPhone/iPad. Safari decide l'autoplay
   leggendo l'ATTRIBUTO muted, che React non scrive (imposta solo la
   proprietà): senza, il video resta fermo e vuoto. Qui muted si imposta a
   mano prima di play(). Il poster (primo fotogramma, stesso nome .jpg) si
   vede subito e resta visibile se l'autoplay è bloccato (es. Risparmio
   energetico): in quel caso compare un pulsante per avviarlo a mano. */
function VideoLoop({ src }) {
  const ref = useRef(null);
  const [fermo, setFermo] = useState(false);
  const avvia = () => {
    const v = anyOf(ref.current);
    if (!v) return;
    v.muted = true; v.defaultMuted = true; v.setAttribute("muted", "");
    const p = v.play();
    if (p && p.then) p.then(() => setFermo(false), () => setFermo(true));
  };
  useEffect(avvia, [src]);
  return (
    <>
      <video ref={ref} src={src} poster={src.replace(/\.mp4$/, ".jpg")} autoPlay muted loop playsInline preload="auto" />
      {fermo && <button className="mediaPlay" onClick={avvia} aria-label={t("Avvia il video")}>▶</button>}
    </>
  );
}

// telefono: registrazione verticale da smartphone, mostrata intera (non
// ritagliata) al centro del riquadro, con gli angoli dello schermo
function Media({ id, ratio = "16 / 9", nota, tipo = "video", telefono = false }) {
  const src = MEDIA[id];
  if (src)
    return (
      <div className={telefono ? "media telefono" : "media"} style={{ aspectRatio: ratio }}>
        {tipo === "video" && /\.(mp4|webm|mov)$/i.test(src) ? (
          <VideoLoop src={src} />
        ) : (
          <img src={src} alt={nota || ""} />
        )}
      </div>
    );
  return (
    <div className="slot" style={{ aspectRatio: ratio }}>
      <code>{tr(id)}</code>
      <p>{tr(nota)}</p>
      <span>{tipo === "video" ? t("Video in loop") : t("Immagine")} · {tr(ratio.replace(" ", ""))}</span>
    </div>
  );
}

/* V04 — curva iRating che sale, disegnata nel sito (niente video): 30 giorni
   prima della prima sessione di coaching e 30 dopo. Si anima solo quando è
   visibile; con "riduci movimento" attivo mostra subito il risultato finale.
   I numeri sono un esempio, e lo dice. */
const CURVA_V04 = (() => {
  const out = [0].slice(0, 0);
  let seme = 7;
  const caso = () => { seme = (seme * 9301 + 49297) % 233280; return seme / 233280 - 0.5; };
  for (let g = 0; g <= 60; g++) {
    const prima = 1450 + caso() * 46 - (g % 7 === 3 ? 18 : 0);
    const q = (g - 30) / 30;
    const dopo = 1450 + 8550 * Math.pow(q, 1.45) + caso() * (60 + 380 * q);
    out.push(Math.round(g <= 30 ? prima : g === 60 ? 10000 : dopo));
  }
  return out;
})();

function AnimazioneIRating({ ratio = "4 / 3" }) {
  const box = useRef(anyOf(null));
  const [p, setP] = useState(0); // avanzamento 0..1 del disegno
  useEffect(() => {
    const ridotto = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (ridotto) { setP(1); return; }
    let raf = 0, visibile = false, inizio = 0;
    const CICLO = 9000, DISEGNO = 5200;
    const passo = (ora) => {
      if (!inizio) inizio = ora;
      const t = (ora - inizio) % CICLO;
      setP(Math.min(1, t / DISEGNO));
      if (visibile) raf = requestAnimationFrame(passo);
    };
    const io = new IntersectionObserver(([e]) => {
      visibile = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (visibile) { inizio = 0; raf = requestAnimationFrame(passo); }
    }, { threshold: 0.3 });
    if (box.current) io.observe(box.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, []);

  const W = 400, H = 220, top = 14, bas = 196;
  const min = 1000, max = 10400;
  const x = (i) => 8 + (i / 60) * (W - 16);
  const y = (v) => bas - ((v - min) / (max - min)) * (bas - top);
  const n = CURVA_V04.length;
  const ultimo = Math.max(1, Math.round(p * (n - 1)));
  const punti = CURVA_V04.slice(0, ultimo + 1).map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  const linea = "M" + punti.join(" L");
  const area = `${linea} L${x(ultimo).toFixed(1)},${bas} L${x(0)},${bas} Z`;
  const valore = CURVA_V04[ultimo];
  const delta = valore - CURVA_V04[30];
  const dopoMarcatore = ultimo >= 30;
  const fine = p >= 1;
  return (
    <div className="media irAnim" ref={box} style={{ aspectRatio: ratio }}
         role="img" aria-label={t("Esempio: iRating da {0} a {1} nell'anno dopo la prima sessione di coaching.", migliaia(CURVA_V04[30]), migliaia(CURVA_V04[60]))}>
      <div className="irAnimTesta" aria-hidden="true">
        <div>
          <span className="irAnimEt">{t("iRating")}</span>
          <b className="irAnimVal mn">{migliaia(valore)}<span className="irAnimTrofeo" data-on={fine ? "1" : "0"} aria-hidden="true">🏆</span></b>
        </div>
        <span className="irAnimDelta" data-on={fine ? "1" : "0"}>+{migliaia(Math.max(0, delta))} iR</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="irAnimFondo" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--verde)" stopOpacity=".28" />
            <stop offset="1" stopColor="var(--verde)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={top + (bas - top) * f} y2={top + (bas - top) * f} className="irAnimGriglia" vectorEffect="non-scaling-stroke" />)}
        <line x1={x(30)} x2={x(30)} y1={top - 6} y2={bas} className="irAnimMarca" vectorEffect="non-scaling-stroke" data-on={dopoMarcatore ? "1" : "0"} />
        <path d={area} fill="url(#irAnimFondo)" />
        <path d={linea} className="irAnimLinea" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="irAnimMarcaEt" data-on={dopoMarcatore ? "1" : "0"} style={{ left: `${(x(30) / W) * 100}%` }} aria-hidden="true">{t("1ª sessione di coaching")}</span>
      <div className="irAnimPiede" aria-hidden="true"><span>{t("Prima del coaching")}</span><span className="irAnimEsempio">{t("esempio")}</span><span>{t("1 anno dopo")}</span></div>
    </div>
  );
}

/* V03 — sessione live vista dal coach, disegnata nel sito (niente video):
   mappa della pista con l'allievo che gira, gas e freno dell'allievo sopra
   il giro di riferimento del coach, distacco che cresce in frenata e nota
   del coach. Pista inventata, numeri di esempio. Si anima solo quando è
   visibile; con "riduci movimento" resta ferma sul momento della nota. */
const PISTA_V03 = (() => {
  // tracciato inventato: punti di controllo lisciati (Catmull-Rom), poi
  // ricampionati a passo costante così il puntino va a velocità regolare
  const c = [[22,80],[58,84],[82,79],[90,66],[80,56],[62,58],[52,47],[58,34],[78,28],[86,17],[70,10],[40,13],[20,22],[12,40],[22,52],[16,66]];
  const fitti = [[0, 0]].slice(0, 0);
  for (let i = 0; i < c.length; i++) {
    const p0 = c[(i - 1 + c.length) % c.length], p1 = c[i], p2 = c[(i + 1) % c.length], p3 = c[(i + 2) % c.length];
    for (let k = 0; k < 20; k++) {
      const q = k / 20, q2 = q * q, q3 = q2 * q;
      const f = (a, b, d, e) => 0.5 * (2 * b + (d - a) * q + (2 * a - 5 * b + 4 * d - e) * q2 + (3 * b - a - 3 * d + e) * q3);
      fitti.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  fitti.push(fitti[0]);
  const lung = [0];
  for (let i = 1; i < fitti.length; i++) lung.push(lung[i - 1] + Math.hypot(fitti[i][0] - fitti[i - 1][0], fitti[i][1] - fitti[i - 1][1]));
  const tot = lung[lung.length - 1], out = [[0, 0]].slice(0, 0);
  let j = 0;
  for (let i = 0; i <= 240; i++) {
    const d = (i / 240) * tot;
    while (j < lung.length - 2 && lung[j + 1] < d) j++;
    const r = (d - lung[j]) / (lung[j + 1] - lung[j] || 1);
    out.push([fitti[j][0] + (fitti[j + 1][0] - fitti[j][0]) * r, fitti[j][1] + (fitti[j + 1][1] - fitti[j][1]) * r]);
  }
  return out;
})();
/* Dalla forma della pista: curvatura punto per punto, curve principali
   (dove si frena), poi velocità e tempi simulati per il giro del coach e
   per quello dell'allievo, che frena prima e apre il gas più tardi. */
const DATI_V03 = (() => {
  const P = PISTA_V03, n = P.length - 1;
  const dir = [0].slice(0, 0);
  for (let i = 0; i < n; i++) dir.push(Math.atan2(P[i + 1][1] - P[i][1], P[i + 1][0] - P[i][0]));
  const k0 = dir.map((a, i) => { let d = dir[(i + 1) % n] - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; });
  const k = k0.map((_, i) => { let s = 0; for (let j = -5; j <= 5; j++) s += k0[(i + j + n) % n]; return s / 11; });
  const ass = k.map(Math.abs);
  const picchi = [{ i: 0, v: 0 }].slice(0, 0);
  for (let i = 0; i < n; i++) {
    let max = true;
    for (let j = -14; j <= 14; j++) if (j && ass[(i + j + n) % n] > ass[i]) { max = false; break; }
    if (max && ass[i] > 0.03) picchi.push({ i, v: ass[i] });
  }
  const top = picchi.sort((a, b) => b.v - a.v).slice(0, 5).sort((a, b) => a.i - b.i);
  const vmax = Math.max(...top.map((q) => q.v));
  const zone = top.map((q) => ({ c: ((q.i / n) - 0.04 + 1) % 1, f: q.v / vmax }));
  const rel = (u, a) => ((u - a + 1.5) % 1) - 0.5;
  const freno = (u, rif, forza = 1) => {
    let v = 0;
    for (const { c, f } of zone) {
      const x = rel(u, rif ? c : c - 0.0022), pic = 0.007, fin = 0.022 + 0.03 * f + (rif ? 0 : 0.002), alto = (rif ? 1 : forza) * (0.5 + 0.5 * f);
      if (x >= 0 && x <= pic) v = Math.max(v, alto * x / pic);
      else if (x > pic && x <= fin) v = Math.max(v, alto * (1 - (x - pic) / (fin - pic)));
    }
    return v;
  };
  const gas = (u, rif) => {
    let v = 1;
    for (const { c, f } of zone) {
      const x = rel(u, rif ? c : c - 0.0022), fin = 0.035 + 0.035 * f + (rif ? 0 : 0.004), sale = rif ? 0.03 : 0.034;
      if (x >= -0.006 && x < 0) v = Math.min(v, -x / 0.006);
      else if (x >= 0 && x <= fin) v = 0;
      else if (x > fin && x < fin + sale) v = Math.min(v, (x - fin) / sale);
    }
    return v;
  };
  // velocità (km/h) e tempo cumulato (s) su M passi: tre giri per arrivare a regime
  const M = 480, L = 4600;
  const simula = (rif, forza = 1) => {
    let v = 200;
    const vel = [0].slice(0, 0), tem = [0];
    for (let giro = 0; giro < 3; giro++) {
      for (let m = 0; m < M; m++) {
        const u = m / M;
        v += gas(u, rif) * 7.5 * (1 - v / 292) - freno(u, rif, forza) * 9.5 - 0.25;
        v = Math.max(70, v);
        if (giro === 2) { vel.push(v); tem.push(tem[tem.length - 1] + (L / M) / (v / 3.6)); }
      }
    }
    return { vel, tem };
  };
  // pressione sul freno dell'allievo scelta perché perda circa 4 decimi sul giro
  const rif = simula(true);
  let lo = 0.6, hi = 1.1, all = simula(false, 1);
  for (let it = 0; it < 22; it++) {
    const mid = (lo + hi) / 2;
    all = simula(false, mid);
    if (all.tem[M] - rif.tem[M] > 0.42) hi = mid; else lo = mid;
  }
  const forzaAll = (lo + hi) / 2;
  return { k, dir, zone, freno: (u, r) => freno(u, r, forzaAll), gas, M, rif, all };
})();
const marciaV03 = (v) => [0, 95, 130, 165, 200, 235, 268].filter((s) => v >= s).length;

function disegnaOnboard(ctx, w, h, u, vel) {
  const D = DATI_V03, n = D.k.length;
  const kAt = (q) => { const x = (((q % 1) + 1) % 1) * n, i = Math.floor(x), r = x - i; return D.k[i % n] * (1 - r) + D.k[(i + 1) % n] * r; };
  const hor = Math.round(h * 0.42);
  // cielo al tramonto
  const cielo = ctx.createLinearGradient(0, 0, 0, hor);
  cielo.addColorStop(0, "#1b2232"); cielo.addColorStop(0.65, "#4d4a63"); cielo.addColorStop(1, "#c98a62");
  ctx.fillStyle = cielo; ctx.fillRect(0, 0, w, hor);
  // colline: scorrono con la direzione della macchina
  const dirAt = D.dir[Math.floor(u * n) % n];
  const strato = (scala, alt, col, sp) => {
    ctx.beginPath(); ctx.moveTo(0, hor);
    for (let x = 0; x <= w + 4; x += 4) {
      const X = x + dirAt * w * sp;
      ctx.lineTo(x, hor - h * alt * (0.55 + 0.25 * Math.sin(X / (31 * scala)) + 0.2 * Math.sin(X / (11 * scala) + 1.3)));
    }
    ctx.lineTo(w, hor); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  };
  strato(2.2, 0.1, "#3a3546", 0.5); strato(1.3, 0.06, "#262a30", 0.9);
  // strada in prospettiva, riga per riga dal basso verso l'orizzonte
  const pos = u * n * 1.0, S = w * 0.16, zc = 1.6;
  let dirz = 0, X = 0, zPrima = zc;
  const camX = -kAt(u) * 26;
  for (let y = h; y > hor; y--) {
    const d = (y - hor) / (h - hor), z = zc / d, dz = z - zPrima; zPrima = z;
    const kk = kAt(u + z / n);
    dirz += kk * dz; X += dirz * dz;
    const sx = w / 2 + (X - camX) * d * S, hw = 2.6 * d * S, kw = 0.45 * d * S;
    const banda = Math.floor((pos + z) * 1.4) % 2, curva = Math.abs(kk) > 0.022;
    const nebbia = Math.min(1, Math.pow(1 - d, 6) * 1.2);
    const mix = (a, b) => `rgb(${a.map((c, i) => Math.round(c + (b[i] - c) * nebbia)).join(",")})`;
    const haze = [120, 104, 110];
    ctx.fillStyle = mix(banda ? [46, 70, 42] : [41, 63, 38], haze); ctx.fillRect(0, y - 1, w, 1.4);
    if (curva) { ctx.fillStyle = mix(banda ? [196, 52, 44] : [226, 226, 222], haze); ctx.fillRect(sx - hw - kw, y - 1, hw * 2 + kw * 2, 1.4); }
    ctx.fillStyle = mix(Math.floor((pos + z) / 2.5) % 2 ? [60, 62, 67] : [55, 57, 62], haze); ctx.fillRect(sx - hw, y - 1, hw * 2, 1.4);
    const lin = Math.max(0.6, 0.07 * d * S);
    ctx.fillStyle = mix([210, 210, 205], haze); ctx.fillRect(sx - hw, y - 1, lin, 1.4); ctx.fillRect(sx + hw - lin, y - 1, lin, 1.4);
  }
  // abitacolo: cruscotto e volante che gira con la curva
  ctx.fillStyle = "#0c0d10";
  ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, h * 0.86); ctx.quadraticCurveTo(w / 2, h * 0.74, w, h * 0.86); ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  const rot = Math.max(-0.45, Math.min(0.45, kAt(u + 0.01) * 7));
  const R = h * 0.3, cx = w / 2, cy = h * 1.05;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
  ctx.lineWidth = h * 0.055; ctx.strokeStyle = "#1c1e23"; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(0, 0, R, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  ctx.lineWidth = h * 0.012; ctx.strokeStyle = "#33373e";
  ctx.beginPath(); ctx.arc(0, 0, R + h * 0.022, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  ctx.fillStyle = "#F2C84B"; ctx.fillRect(-h * 0.012, -R - h * 0.028, h * 0.024, h * 0.05);
  // display sul volante
  const bw = h * 0.36, bh = h * 0.15;
  ctx.fillStyle = "#16181c"; ctx.fillRect(-bw / 2, -R * 0.52 - bh / 2, bw, bh);
  ctx.fillStyle = "#050607"; ctx.fillRect(-bw / 2 + 2, -R * 0.52 - bh / 2 + 2, bw - 4, bh - 4);
  const marcia = marciaV03(vel), soglie = [0, 95, 130, 165, 200, 235, 268, 300];
  const giri = Math.min(1, Math.max(0, (vel - soglie[marcia - 1]) / (soglie[marcia] - soglie[marcia - 1])));
  for (let l = 0; l < 8; l++) {
    ctx.fillStyle = l / 8 < giri ? (l < 4 ? "#4CC98A" : l < 6 ? "#F2C84B" : "#EF5A52") : "#22252a";
    ctx.beginPath(); ctx.arc(-bw / 2 + bw * (l + 0.5) / 8, -R * 0.52 - bh / 2 - h * 0.025, h * 0.011, 0, Math.PI * 2); ctx.fill();
  }
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#E9EBEE";
  ctx.font = `700 ${Math.round(bh * 0.62)}px ui-monospace, Menlo, monospace`;
  ctx.fillText(String(marcia), 0, -R * 0.52);
  ctx.font = `600 ${Math.round(bh * 0.34)}px ui-monospace, Menlo, monospace`;
  ctx.fillText(String(Math.round(vel)), -bw * 0.32, -R * 0.52);
  ctx.fillText("km/h", bw * 0.32, -R * 0.52);
  ctx.restore();
}

function AnimazioneSessione({ ratio = "4 / 3" }) {
  const box = useRef(anyOf(null));
  const tela = useRef(anyOf(null));
  const [u, setU] = useState(0); // avanzamento del giro 0..1
  useEffect(() => {
    const ridotto = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (ridotto) { setU(0.22); return; }
    let raf = 0, visibile = false, inizio = 0;
    const GIRO = 16000;
    const passo = (ora) => {
      if (!inizio) inizio = ora;
      setU(((ora - inizio) % GIRO) / GIRO);
      if (visibile) raf = requestAnimationFrame(passo);
    };
    const io = new IntersectionObserver(([e]) => {
      visibile = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (visibile) { inizio = 0; raf = requestAnimationFrame(passo); }
    }, { threshold: 0.3 });
    if (box.current) io.observe(box.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, []);

  const D = DATI_V03, M = D.M;
  const m = Math.min(M - 1, Math.floor(u * M));
  const vel = D.all.vel[m];
  useEffect(() => {
    const c = tela.current;
    if (!c) return;
    const r = c.getBoundingClientRect(), dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (c.width !== w * dpr || c.height !== h * dpr) { c.width = w * dpr; c.height = h * dpr; }
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    disegnaOnboard(ctx, w, h, u, vel);
  });

  const W = 200, H = 80;
  const traccia = (f, fino, y0, y1) => {
    const pts = [""].slice(0, 0);
    const last = Math.max(1, Math.round(fino * (M - 1)));
    for (let i = 0; i <= last; i += 3) pts.push(`${((i / (M - 1)) * W).toFixed(1)},${(y1 - f(i) * (y1 - y0)).toFixed(1)}`);
    return "M" + pts.join(" L");
  };
  const vN = (arr) => (i) => (arr[i] - 60) / 240;
  const sep = linguaCorrente() === "en" ? "." : ",";
  const secondi = D.all.tem[m];
  const tempo = `${Math.floor(secondi / 60)}:${(secondi % 60).toFixed(1).padStart(4, "0")}`.replace(".", sep);
  const distacco = (D.all.tem[m] - D.rif.tem[m]).toFixed(2).replace(".", sep);
  const z0 = D.zone[0]?.c ?? 0.1, z2 = D.zone[Math.min(2, D.zone.length - 1)]?.c ?? 0.6;
  const dentro = (a, b) => ((u - a + 1) % 1) < b;
  const nota1 = dentro(z0 + 0.03, 0.14), nota2 = dentro(z2 + 0.05, 0.13);
  const parla = nota1 || nota2;
  const [px, py] = PISTA_V03[Math.round(u * (PISTA_V03.length - 1))];
  const pista = "M" + PISTA_V03.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(" L") + " Z";
  const cx = (u * W).toFixed(1);
  return (
    <div className="media liveAnim" ref={box} style={{ aspectRatio: ratio }}
         role="img" aria-label={t("Esempio di sessione live: il coach segue la telemetria dell'allievo in tempo reale, la confronta con il proprio giro e gli dice dove frenare.")}>
      <div className="liveTesta" aria-hidden="true">
        <span className="livePunto">LIVE</span>
        <span>{t("Giro")} 7</span>
        <span className="liveTempo">{tempo}</span>
        <span className="liveDelta">+{distacco} s</span>
      </div>
      <div className="liveOnboard" aria-hidden="true">
        <canvas ref={tela} />
        <div className="liveMappa">
          <svg viewBox="4 2 92 92">
            <path d={pista} fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="4" strokeLinejoin="round" />
            <circle cx={px} cy={py} r="7" fill="var(--verde)" stroke="#000" strokeWidth="2" />
          </svg>
        </div>
        <div className="liveCam" data-on={parla ? "1" : "0"}>
          <svg viewBox="0 0 80 60" preserveAspectRatio="xMidYMax meet">
            <ellipse cx="40" cy="64" rx="27" ry="20" fill="#4a5262" />
            <circle cx="40" cy="27" r="12" fill="#8a7a6e" />
            <path d="M27 27a13 13 0 0 1 26 0" fill="none" stroke="#111" strokeWidth="3" />
            <rect x="24" y="24" width="5" height="9" rx="2" fill="#111" />
            <rect x="51" y="24" width="5" height="9" rx="2" fill="#111" />
            <path d="M27 32q2 8 9 8" fill="none" stroke="#111" strokeWidth="1.6" />
          </svg>
          <span>{t("Coach")}</span>
          <div className="liveOnde"><i /><i /><i /></div>
        </div>
        <div className="liveSott" data-on={nota1 ? "1" : "0"}><b>{t("Coach")}</b>{t("Hai frenato 10 metri troppo presto: aspetta il cartello dei 100.")}</div>
        <div className="liveSott" data-on={nota2 ? "1" : "0"}><b>{t("Coach")}</b>{t("In uscita apri il gas prima: guadagni tutto il rettilineo.")}</div>
      </div>
      <div className="liveTele" aria-hidden="true">
        <span className="liveTeleEt" style={{ top: "5%" }}>{t("Velocità")}</span>
        <span className="liveTeleEt" style={{ top: "60%" }}>{t("Gas")}</span>
        <span className="liveTeleEt" style={{ top: "80%" }}>{t("Freno")}</span>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          <line x1="0" x2={W} y1="46" y2="46" className="liveSep" vectorEffect="non-scaling-stroke" />
          <path d={traccia(vN(D.rif.vel), 1, 6, 44)} className="liveRif" vectorEffect="non-scaling-stroke" />
          <path d={traccia(vN(D.all.vel), u, 6, 44)} className="liveVel" vectorEffect="non-scaling-stroke" />
          <path d={traccia((i) => D.gas(i / M, true), 1, 50, 62)} className="liveRif" vectorEffect="non-scaling-stroke" />
          <path d={traccia((i) => D.gas(i / M, false), u, 50, 62)} className="liveGas" vectorEffect="non-scaling-stroke" />
          <path d={traccia((i) => D.freno(i / M, true), 1, 66, 78)} className="liveRif" vectorEffect="non-scaling-stroke" />
          <path d={traccia((i) => D.freno(i / M, false), u, 66, 78)} className="liveFreno" vectorEffect="non-scaling-stroke" />
          <line x1={cx} x2={cx} y1="0" y2={H} className="liveCursore" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <div className="livePiede" aria-hidden="true">
        <span className="liveLeg"><i />{t("Allievo")}</span>
        <span className="liveLeg"><i className="rif" />{t("Giro del coach")}</span>
        <span className="irAnimEsempio">{t("esempio")}</span>
      </div>
    </div>
  );
}

function Spark({ curva, start, w = 110, h = 36 }) {
  const min = Math.min(...curva), max = Math.max(...curva);
  const pts = curva.map((v, i) => {
    const x = (i / (curva.length - 1)) * w;
    const y = h - 3 - ((v - min) / (max - min || 1)) * (h - 7);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const sx = ((start / (curva.length - 1)) * w).toFixed(1);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t("Andamento iRating allievi")}
         style={{ marginLeft: "auto", flex: "none" }}>
      {/* colori dal tema corrente (var(--...)), non esadecimali fissi: prima
         sfasavano rispetto al resto della pagina a ogni cambio di identità
         visiva — il marcatore è neutro (--grigio), il "prima" è muto
         (--grigio2), il "dopo" è il colore del dato verificato (--blu2) */}
      <line x1={sx} y1="0" x2={sx} y2={h} stroke="var(--grigio)" strokeWidth="1" strokeDasharray="2 2" />
      <polyline points={pts.slice(0, start + 1).join(" ")} fill="none" stroke="var(--grigio2)" strokeWidth="1.5" />
      <polyline points={pts.slice(start).join(" ")} fill="none" stroke="var(--verde)" strokeWidth="2" />
    </svg>
  );
}


/* EditorIdentita: dove coach e pilota scelgono come compaiono. Di default
   e' la targa col numero di gara (marchio anonimo); la foto e' una scelta
   personale e facoltativa, che si puo' sempre togliere per tornare alla
   targa. Nella demo la foto resta nel browser, non viene caricata. */
// senzaFoto: solo numero e banda (il coach: la sua targa si salva sul server, la foto no)
function EditorIdentita({ numero, setNumero, foto, setFoto, cat = "coperte", nome = "", banda = "", setBanda = anyOf(null), accanto = anyOf(null), senzaFoto = false }) {
  const scegliFoto = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const r = new FileReader();
    r.onload = () => setFoto(String(r.result));
    r.readAsDataURL(file);
    e.target.value = "";
  };
  return (
    <div className="editorId">
      <div className="editorIdTarga">
        <Identita numero={numero} foto={foto} cat={cat} nome={nome} taglia="xl" banda={banda} />
        {accanto}
      </div>
      <div className="editorIdCampi">
        <div className="campo" style={{ marginBottom: 10 }}>
          <label htmlFor="idNumero">{t("Numero di gara")}</label>
          <input id="idNumero" className="mn" inputMode="numeric" maxLength={2} value={numero}
                 style={{ maxWidth: 96 }}
                 onChange={(e) => setNumero(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))} />
        </div>
        {setBanda && !foto && (
          <fieldset className="bandaScelta">
            <legend>{t("Colore della banda")}</legend>
            <div className="bandaLista">
              {BANDE.map((b) => (
                <button key={b.k} type="button" className="bandaPunto" style={{ background: b.k }}
                        aria-label={b.l} title={b.l} aria-pressed={banda === b.k}
                        onClick={() => setBanda(banda === b.k ? "" : b.k)} />
              ))}
            </div>
          </fieldset>
        )}
        {!senzaFoto && <div className="editorIdAzioni">
          <label className="b b-ghost fileBtn">
            {foto ? t("Cambia foto") : t("Usa una tua foto")}
            <input type="file" accept="image/*" onChange={scegliFoto} />
          </label>
          {foto && <button className="b b-ghost" onClick={() => setFoto(null)}>{t("Torna alla targa")}</button>}
        </div>}
        <p className="nota" style={{ marginTop: 8 }}>{senzaFoto ? t("Su CORDA compari con il tuo numero di gara: i piloti vedono questa targa nell'elenco dei coach.") : t("Su CORDA compari con il tuo numero di gara. La foto è facoltativa e prende il posto della targa.")}</p>
      </div>
    </div>
  );
}

/* Settori: indicatore di avanzamento per i flussi a tappe, letto come i
   tre settori di un giro. Verde = settore chiuso, viola = quello in corso,
   grafite = ancora da fare. */
function Settori({ attivo, etichette }) {
  return (
    <ol className="settori" aria-label={t("Passo {0} di {1}", attivo, etichette.length)}>
      {etichette.map((e, i) => (
        <li key={e} data-stato={i + 1 < attivo ? "fatto" : i + 1 === attivo ? "ora" : "dopo"}
            aria-current={i + 1 === attivo ? "step" : undefined}>
          <span className="mn">S{i + 1}</span> {tr(e)}
        </li>
      ))}
    </ol>
  );
}

/* ---------------------------------- HOME ---------------------------------- */

/* La torre dei tempi: coach ordinati per iR mediano guadagnato dagli
   allievi. Viola solo per il primo (il "settore viola", il migliore della
   lista), verde per gli altri guadagni. Nessun volto: targhe. */
function TorreTempi({ coaches, titolo, sottotitolo = "", onApri = anyOf(null), entra = false, misura = "allievi" }) {
  return (
    <div className="torre" data-entra={entra ? "1" : "0"}>
      <div className="torreTesta"><span><b>{tr(titolo)}</b>{sottotitolo ? ` · ${sottotitolo}` : ""}</span><span>{misura === "ir" ? t("iRating") : t("iR allievi · tempo")}</span></div>
      {coaches.map((c, i) => {
        const Tag = onApri ? "button" : "div";
        return (
          <Tag key={c.id} className="torreRiga" data-primo={i === 0 ? "1" : "0"}
               {...(onApri ? { onClick: () => onApri(c), type: "button" } : {})}>
            <span className="torrePos">{i + 1}</span>
            <Identita numero={c.numero} foto={c.foto} cat={c.cat[0]} nome={c.nome} banda={anyOf(c).banda || ""} />
            <span className="torreNome">{tr(c.nome)}<small>{c.spec.map(tr).join(", ")}</small></span>
            {misura === "ir"
              ? <span className="torreDelta">{tr(irTesto(c.ir))}</span>
              : <><span className="torreDelta">+{tr(c.irMed)}</span><span className="torreGg">{tr(c.gg)}{" "}{t("gg")}</span></>}
          </Tag>
        );
      })}
    </div>
  );
}

/* Vetrina pubblica dei coach (senza accesso): chi visita il sito vede chi
   c'è, in che lingua fa coaching e quanto costa, e si registra per
   prenotare. Dati dal server (/api/vetrina, solo profilo pubblico); nella
   demo i coach di esempio. */
function VetrinaCoach({ vaiRegistrazione, vaiCandidatura }) {
  const [coaches, setCoaches] = useState(anyOf(modoLive ? null : COACHES));
  const [errore, setErrore] = useState(anyOf(null));
  const [lingua, setLingua] = useState("");
  const [vettura, setVettura] = useState("");
  const [aperto, setAperto] = useState("");
  const carica = () => {
    setErrore(null);
    api("GET", "/api/vetrina").then((r) => setCoaches(r.map(adattaCoach))).catch(setErrore);
  };
  useEffect(() => { if (modoLive) carica(); }, []);
  const tutti = coaches || [];
  const lingueUsate = tutti.flatMap((c) => c.lingue || []);
  const lingueDisp = ordinaLingue().filter((k) => lingueUsate.includes(k));
  const vettureDisp = [""].slice(0, 0);
  tutti.forEach((c) => (c.auto || []).forEach((v) => { if (!vettureDisp.includes(v)) vettureDisp.push(v); }));
  vettureDisp.sort((a, b) => a.localeCompare(b));
  const lista = tutti
    .filter((c) => (!lingua || (c.lingue || []).includes(lingua)) && (!vettura || c.auto.includes(vettura)))
    .sort((a, b) => (b.ir || 0) - (a.ir || 0));
  const prezzi = tutti.map((c) => c.prezzo).filter((x) => x > 0);

  return (
    <div className="w vetrina">
      <div className="paginaTesta">
        <h1 className="paginaTitolo">{t("I coach di CORDA")}</h1>
        {coaches && <span className="paginaConta mn">{tr(lista.length)}{" "}{t("coach")}</span>}
      </div>
      <p className="lead vetrinaLead">{t("Guarda chi c'è prima di registrarti: iRating, vetture, lingua e prezzi. Per scrivere a un coach e prenotare ti serve un account, ed è gratis.")}</p>

      <ul className="vetrinaPunti">
        <li><b>{t("Account gratis.")}</b>{" "}{t("Paghi solo i pacchetti di ore che scegli.")}</li>
        <li><b>{t("Pagamento protetto.")}</b>{" "}{t("Il coach viene pagato solo dopo la sessione e hai 72 ore per segnalare un problema: se non si presenta, l'ora torna a te.")}</li>
        <li><b>{t("Le ore restano tue.")}</b>{" "}{t("Le usi quando vuoi, sul calendario del coach.")}</li>
      </ul>
      {!modoLive && <p className="nota">{t("Demo: coach e prezzi di esempio.")}</p>}

      {errore && (
        <div className="blocco">
          <p style={{ margin: 0 }}>{t("Non riusciamo a caricare i coach in questo momento.")}</p>
          <button className="b b-ghost" style={{ marginTop: 12 }} onClick={carica}>{t("Riprova")}</button>
        </div>
      )}
      {!coaches && !errore && <p className="nota">{t("Carico i coach…")}</p>}

      {coaches && tutti.length === 0 && (
        <div className="blocco vetrinaVuota">
          <p style={{ marginTop: 0 }}><b>{t("I primi coach stanno preparando il profilo.")}</b>{" "}{t("Crea l'account adesso: appena aprono le prenotazioni ti avvisiamo per email.")}</p>
          <div className="ctas" style={{ marginTop: 14 }}>
            <button className="b b-blu" onClick={vaiRegistrazione}>{t("Crea un account gratis")}</button>
            <button className="b b-ghost" onClick={vaiCandidatura}>{t("Sei un coach? Candidati")}</button>
          </div>
        </div>
      )}

      {tutti.length > 0 && (
        <>
          <div className="vetrinaFiltri">
            {lingueDisp.length > 1 && (
              <div className="campo">
                <label htmlFor="vt-lingua">{t("Lingua del coach")}</label>
                <select id="vt-lingua" value={lingua} onChange={(e) => setLingua(e.target.value)}>
                  <option value="">{t("Tutte le lingue")}</option>
                  {lingueDisp.map((k) => <option key={k} value={k}>{tr(nomeLingua(k))}</option>)}
                </select>
              </div>
            )}
            {vettureDisp.length > 1 && (
              <div className="campo">
                <label htmlFor="vt-auto">{t("Vettura")}</label>
                <select id="vt-auto" value={vettura} onChange={(e) => setVettura(e.target.value)}>
                  <option value="">{t("Tutte le vetture")}</option>
                  {vettureDisp.map((v) => <option key={v} value={v}>{tr(v)}</option>)}
                </select>
              </div>
            )}
          </div>
          {prezzi.length > 0 && (
            <p className="nota">{Math.min(...prezzi) === Math.max(...prezzi)
              ? t("Da {0} € l'ora. Ordinati per iRating del coach, indicato da lui e aggiornato dal suo profilo.", Math.min(...prezzi))
              : t("Prezzi da {0} a {1} € l'ora. Ordinati per iRating del coach, indicato da lui e aggiornato dal suo profilo.", Math.min(...prezzi), Math.max(...prezzi))}</p>
          )}
          {lista.length === 0 && (
            <div className="blocco">
              <p style={{ margin: 0 }}>{t("Nessun coach con questi filtri.")}</p>
              <button className="b b-ghost" style={{ marginTop: 12 }} onClick={() => { setLingua(""); setVettura(""); }}>{t("Azzera i filtri")}</button>
            </div>
          )}
          <div className="vetrinaGriglia">
            {lista.map((c) => {
              const apri = aperto === String(c.id);
              return (
                <article className="vetrinaCard" key={c.id}>
                  <div className="vetrinaTesta">
                    <Identita numero={c.numero} foto={c.foto} cat={c.cat[0]} nome={c.nome} banda={anyOf(c).banda || ""} taglia="lg" />
                    <div className="vetrinaNome">
                      <h2>{tr(c.nome)}</h2>
                      <LingueCoach c={c} />
                    </div>
                  </div>
                  <div className="vetrinaNumeri">
                    <div><b className="mn">{tr(irTesto(c.ir))}</b><span>{t("iRating")}</span></div>
                    <div><b className="mn">{c.prezzo ? t("da {0} €", tr(c.prezzo)) : "—"}</b><span>{t("all'ora")}</span></div>
                  </div>
                  {c.auto.length > 0 && (
                    <div className="chips">
                      {c.auto.slice(0, 4).map((a) => <span className="chip" key={a}>{tr(a)}</span>)}
                      {c.auto.length > 4 && <span className="chip">+{tr(c.auto.length - 4)}</span>}
                    </div>
                  )}
                  {c.bio && <p className={apri ? "vetrinaBio" : "vetrinaBio corta"}>{tr(c.bio)}</p>}
                  {(c.offerte || []).length > 0 && (
                    <div className="vetrinaPacchetti">
                      {c.offerte.map((o, i) => (
                        <span key={o.id || i}><b className="mn">{tr(o.ore)}{" "}{o.ore === 1 ? t("ora") : t("ore")}</b>{" · "}{tr(eur2(o.totale ?? o.prezzo))}{" €"}</span>
                      ))}
                    </div>
                  )}
                  <div className="vetrinaAzioni">
                    <button className="b b-blu" onClick={vaiRegistrazione}>{ACCESSO_ANTICIPATO ? t("Registrati, ti avvisiamo all'apertura") : t("Registrati per prenotare")}</button>
                    {c.bio && c.bio.length > 140 && (
                      <button className="apri" onClick={() => setAperto(apri ? "" : String(c.id))}>{apri ? t("Meno") : t("Leggi tutto")}</button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <div className="duo vetrinaDuo">
        <div className="blocco">
          <h3>{t("Sei un pilota?")}</h3>
          <p>{t("Crei l'account in un minuto, scrivi al coach in chat e prenoti dal suo calendario. Note, compiti e materiali restano nel tuo percorso.")}</p>
          <button className="b b-blu" onClick={vaiRegistrazione}>{t("Crea un account gratis")}</button>
        </div>
        <div className="blocco">
          <h3>{t("Sei un coach?")}</h3>
          <p>{t("Fatti trovare dai piloti: profilo, calendario, pagamenti e chat in un posto solo. Crei il profilo gratis; la commissione si paga solo sulle ore svolte e scende dal 15% all'8% con le ore fatte con lo stesso pilota.")}</p>
          <button className="b b-ghost" onClick={vaiCandidatura}>{t("Candidati come coach")}</button>
        </div>
      </div>
    </div>
  );
}

function Home({ vaiLogin, vaiCandidatura, vaiVetrina }) {
  const classifica = [...COACHES].sort((a, b) => b.irMed - a.irMed).slice(0, 5);
  const perIr = [...COACHES].sort((a, b) => b.ir - a.ir).slice(0, 5);
  const esempio = COACHES[0];

  return (
    <>
      <section className="hero">
        <div className="w herogrid">
          <div>
            <BadgeIRacing />
            <h1 className="h1">{t("La piattaforma che unisce piloti e coach.")}</h1>
            <p className="lead">{STAT_ALLIEVI
              ? t("Qui i coach non si scelgono dalle stelline, ma da quanto fanno salire l'iRating dei loro allievi. Scorri e scopri come.")
              : t("Scegli il coach dal suo iRating, dalle vetture che conosce, dalla lingua e dal prezzo. Prenoti, paghi e fai la sessione live, tutto qui.")}</p>
            <div className="ctas">
              <button className="b b-blu b-lg" onClick={() => vaiLogin("pilota")}>{t("Trova un coach")}</button>
              <button className="b b-ghost b-lg" onClick={vaiCandidatura}>{t("Candidati come coach")}</button>
            </div>
            <button className="linkVetrina" onClick={vaiVetrina}>{t("Guarda i coach e i prezzi, senza registrarti")}{" →"}</button>
          </div>
          {STAT_ALLIEVI ? (
            <div>
              <TorreTempi coaches={classifica} titolo={t("Classifica coach")} sottotitolo={t("ultimi 90 giorni")} entra />
              <p className="torreNota">{t("iR mediano guadagnato dagli allievi dopo la prima sessione, e giorni per ottenerlo.")}</p>
            </div>
          ) : !modoLive ? (
            <div>
              <TorreTempi coaches={perIr} titolo={t("Coach per iRating")} sottotitolo={t("esempio")} misura="ir" entra />
              <p className="torreNota">{t("iRating dichiarato dal coach e aggiornato da lui dal profilo.")}</p>
            </div>
          ) : (
            <div className="blocco comeScegli">
              <div className="eyebrow">{t("Come scegli il coach")}</div>
              <ul className="check">
                <li>{t("Il suo iRating, aggiornato da lui dal profilo.")}</li>
                <li>{t("Le vetture e le serie che conosce.")}</li>
                <li>{t("La lingua in cui fa coaching.")}</li>
                <li>{t("Il prezzo all'ora e i pacchetti di ore.")}</li>
              </ul>
              <button className="b b-ghost" style={{ marginTop: 14 }} onClick={vaiVetrina}>{t("Guarda i coach")}</button>
            </div>
          )}
        </div>
      </section>

      {STAT_ALLIEVI && <section className="band">
        <div className="w bandin">
          <div className="bcell"><b>18</b><span>{t("coach verificati")}</span></div>
          <div className="bcell"><b>+412</b><span>{t("iR mediani per allievo")}</span></div>
          <div className="bcell"><b>{t("30 gg")}</b><span>{t("tempo mediano")}</span></div>
          <div className="bcell"><b>{t("iRacing")}</b><span>{t("unica piattaforma supportata")}</span></div>
        </div>
      </section>}

      <section className="sez" id="come">
        <div className="w">
          <div className="sezhead">
            <h2 className="h2">{t("Tre passaggi, comincia ora.")}</h2>
            <p className="p">{STAT_ALLIEVI ? t("Collega il tuo account iRacing una volta sola. CORDA sa da dove parti e misura quanto migliori.")
              : t("Scegli il coach, prenota un'ora in pista insieme e torna a correre con un piano chiaro.")}</p>
          </div>
          <div className="passi">
            <div className="passo">
              <div className="num">01</div>
              <Media id="V02" ratio="3 / 4" telefono nota={t("Schermata di ricerca coach, con i filtri che si muovono.")} />
              <h3>{t("Da dove partiamo")}</h3>
              <p>{t("Categorie, vetture e obiettivi. Ti mostriamo i coach più adatti al tuo livello, non i più veloci in assoluto.")}</p>
            </div>
            <div className="passo">
              <div className="num">02</div>
              <AnimazioneSessione ratio="4 / 3" />
              <h3>{t("Prima sessione live")}</h3>
              <p>{t("Un'ora in pista insieme, su linee e telemetria. Il coach viene pagato solo dopo la sessione: se non si presenta, l'ora torna a te.")}</p>
            </div>
            <div className="passo">
              <div className="num">03</div>
              <AnimazioneIRating ratio="4 / 3" />
              <h3>{STAT_ALLIEVI ? t("Corri e misura") : t("Corri e migliora")}</h3>
              <p>{STAT_ALLIEVI ? t("Gareggi come sempre. CORDA registra i tuoi risultati e li analizza con i trenta giorni precedenti, mostrando i risultati delle sessioni di coaching.")
                : t("Gareggi come sempre. Note, compiti e materiali del coach restano nel tuo percorso, così ogni sessione riparte da dove eravate rimasti.")}</p>
            </div>
          </div>
        </div>
      </section>

      {STAT_ALLIEVI && (
      <section className="sez">
        <div className="w duo">
          <div>
            <h2 className="h2">{t("Le stelline non fanno guadagnare iRating.")}</h2>
            <p className="p">{t("Chiunque può avere cinque stelle. Far salire chi si allena con te, e dimostrarlo con i dati di iRacing, è un'altra cosa.")}</p>
            <ul className="check">
              <li>{t("Contano solo gli allievi che hanno collegato l'account e dato il consenso.")}</li>
              <li>{t("Minimo otto gare dopo la prima sessione: chi non corre non entra nel conto.")}</li>
              <li>{t("Mediana e non media, così un allievo fuoriclasse non gonfia il risultato.")}</li>
              <li>{t("Normalizzato per fascia: salire da 1.200 non vale quanto salire da 5.000.")}</li>
              <li>{t("Finestra mobile di 90 giorni: chi smette di funzionare scende.")}</li>
            </ul>
          </div>
          <div className="metric">
            <div className="eyebrow">{t("Un allievo di")}{" "}{tr(esempio.nome)}</div>
            <div className="big numero-eroe" style={{ marginTop: 12 }}>{t("+564 iR")}</div>
            <div className="sm">{t("in 22 giorni, 19 gare, circa 179 iR a settimana")}</div>
            <div className="metricCurva">
              <Spark curva={esempio.curva} start={esempio.start} w={420} h={110} />
            </div>
          </div>
        </div>
      </section>
      )}

      <section className="sez">
        <div className="w">
          <div className="sezhead"><h2 className="h2">{t("Due ingressi, due ruoli.")}</h2></div>
          <div className="due">
            <div className="porta">
              <h3>{t("Sono un pilota")}</h3>
              <p>{STAT_ALLIEVI ? t("Cerchi qualcuno che ti faccia trovare tempo o smettere di buttare via le gare. Scegli in base ai risultati con piloti che partivano dal tuo livello, non al canale YouTube più grosso.")
                : t("Cerchi qualcuno che ti faccia trovare tempo o smettere di buttare via le gare. Scegli il coach dal suo iRating, dalle vetture che conosce e dalla lingua, non dal canale YouTube più grosso.")}</p>
              <button className="b b-blu" onClick={() => vaiLogin("pilota")}>{t("Entra come pilota")}</button>
            </div>
            <div className="porta">
              <h3>{t("Sono un coach")}</h3>
              <p>{STAT_ALLIEVI ? t("Hai già allievi su Discord e li gestisci a mano. Qui hai calendario, pagamenti, fatture e uno storico dei risultati che vale più di qualsiasi presentazione. Commissione dal 15% all'8%, più bassa con gli allievi fedeli.")
                : t("Hai già allievi su Discord e li gestisci a mano. Qui hai calendario, pagamenti, chat, note e materiali in un posto solo. Commissione dal 15% all'8%, più bassa con gli allievi fedeli.")}</p>
              <button className="b b-ghost" onClick={vaiCandidatura}>{t("Candidati come coach")}</button>
            </div>
          </div>
        </div>
      </section>

      <section className="sez">
        <div className="w duo">
          <Media id="V05" ratio="16 / 9" nota={t("Montaggio lungo di gare e sorpassi, loop di sfondo per la chiusura.")} />
          <div>
            <h2 className="h2">{t("Partiamo da iRacing.")}</h2>
            <p className="p">{t("Una sola piattaforma, tutte le sue categorie: gran turismo, prototipi, monoposto, ovali. Coach scelti a mano, nessun profilo finto.")}</p>
            <div className="ctas" style={{ marginTop: 26 }}>
              <button className="b b-blu b-lg" onClick={() => vaiLogin("pilota")}>{t("Trova un coach")}</button>
            </div>
          </div>
        </div>
      </section>

      <section className="sez">
        <div className="w">
          <div className="sezhead"><h2 className="h2">{t("Quello che chiedono tutti.")}</h2></div>
          <div className="faq">
            {STAT_ALLIEVI ? (
              <details>
                <summary>{t("Serve per forza collegare l'account iRacing?")}</summary>
                <p>{t("Per prenotare no, per contare nei risultati sì. Senza collegamento la tua crescita non viene misurata e non finisce nel punteggio del coach.")}</p>
              </details>
            ) : (
              <details>
                <summary>{t("Serve collegare l'account iRacing?")}</summary>
                <p>{t("No. Ti registri con email e password, scegli il coach e prenoti.")}</p>
              </details>
            )}
            <details>
              <summary>{t("E se il coach non si presenta?")}</summary>
              <p>{t("Il coach viene pagato solo dopo la sessione. Se non si presenta, lo segnali entro 72 ore dalla fine: l'ora torna nel tuo saldo e puoi riprenotarla o chiederne il rimborso.")}</p>
            </details>
            {STAT_ALLIEVI ? (
              <details>
                <summary>{t("Come faccio a sapere che i numeri sono veri?")}</summary>
                <p>{t("Arrivano dall'account iRacing degli allievi, non da quello del coach. Il coach può leggerli, non modificarli.")}</p>
              </details>
            ) : (
              <details>
                <summary>{t("Da dove arriva l'iRating del coach?")}</summary>
                <p>{t("Lo indica il coach quando si registra e lo aggiorna dal suo profilo: sulla scheda vedi anche quando l'ha aggiornato l'ultima volta. Su iRacing puoi controllarlo cercando il suo nome.")}</p>
              </details>
            )}
            <details>
              <summary>{t("Perché i coach non hanno la foto?")}</summary>
              <p>{STAT_ALLIEVI ? t("Perché si sceglie dai risultati. Ogni coach compare con il suo numero di gara; chi vuole può aggiungere una foto dal proprio profilo.")
                : t("Ogni coach compare con il suo numero di gara; chi vuole può aggiungere una foto dal proprio profilo.")}</p>
            </details>
            <details>
              <summary>{t("Funziona anche su altri simulatori?")}</summary>
              <p>{STAT_ALLIEVI ? t("Al momento no. CORDA lavora solo su iRacing, l'unico dove esiste un dato pubblico e confrontabile su cui misurare il progresso.")
                : t("Al momento no. CORDA lavora solo su iRacing, dove l'iRating dice a colpo d'occhio il livello di un pilota.")}</p>
            </details>
          </div>
        </div>
      </section>

      <footer className="w foot">
        <div className="footgrid">
          <div>
            <div className="brand" style={{ cursor: "default", marginBottom: 10 }}><img className="brandLogo" src="/logo-corda.png" alt="CORDA Racing Academy" width="549" height="120" /></div>
            <div>{t("Coaching per iRacing.")}{!modoLive && <><br />{t("Demo: dati inventati, nessun pagamento reale.")}</>}</div>
          </div>
          <div style={{ fontSize: 12.5, lineHeight: 1.9 }}>{t("CORDA non è affiliata né approvata da iRacing.com Motorsport Simulations.")}</div>
        </div>
      </footer>
    </>
  );
}

/* Casella obbligatoria alla registrazione. I link aprono i testi in una
   nuova scheda, così il modulo già compilato non si perde. */
function AccettaTermini({ ok, setOk }: { ok: boolean; setOk: (v: boolean) => void }) {
  return (
    <label className="accettaTermini">
      <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
      <span>{t("Accetto i")}{" "}<a href="#termini" target="_blank" rel="noopener">{t("Termini di servizio")}</a>{" "}
        {t("e la pagina")}{" "}<a href="#rimborsi" target="_blank" rel="noopener">{t("Rimborsi e cancellazioni")}</a>{t(", e ho letto l'")}<a href="#privacy" target="_blank" rel="noopener">{t("Informativa privacy")}</a>.</span>
    </label>
  );
}

/* ---------------------------------- LOGIN ---------------------------------- */

/* Errore dal server: cosa è successo e cosa fare, mai un codice muto. */
/* Lista d'attesa: l'email resta sul server; al lancio parte un'email sola. */
function ListaAttesa({ emailIniziale = "", coachId = "", compatto = false }) {
  const [email, setEmail] = useState(emailIniziale);
  const [stato, setStato] = useState(""); // "" | "invio" | "ok"
  const [errore, setErrore] = useState(anyOf(null));
  const invia = async (ev) => {
    ev.preventDefault();
    setStato("invio"); setErrore(null);
    try {
      await api("POST", "/api/lista-attesa", { corpo: { email, lingua: linguaCorrente(), ...(coachId ? { coach_id: coachId } : {}) } });
      setStato("ok");
    } catch (e) { setErrore(e); setStato(""); }
  };
  if (stato === "ok") return <p className="attesaOk" role="status">✓ {t("Fatto: ti scriviamo appena si può prenotare. Una sola email, niente pubblicità.")}</p>;
  return (
    <form className={compatto ? "attesaForm compatto" : "attesaForm"} onSubmit={invia}>
      <label htmlFor={`attesa-${coachId || "sito"}`} className="sr">{t("La tua email")}</label>
      <input id={`attesa-${coachId || "sito"}`} type="email" required autoComplete="email" inputMode="email"
             placeholder={t("La tua email")} value={email} onChange={(e) => setEmail(e.target.value)} />
      <button className="b b-rosso" disabled={stato === "invio"}>{stato === "invio" ? t("Attendi…") : t("Avvisami all'apertura")}</button>
      {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
    </form>
  );
}

function BannerAnticipato({ coach = false, email = "" }) {
  const [aperto, setAperto] = useState(false);
  return (
    <div className="bannerAnticipato" role="note">
      <div className="w">
        <p><b>{t("Accesso anticipato.")}</b>{" "}{coach
          ? t("Prepara profilo, agenda e offerte: le prenotazioni apriranno a breve e ti avvisiamo noi. La verifica dei pagamenti si fa al lancio.")
          : t("I coach stanno creando il profilo: le prenotazioni apriranno a breve.")}
          {!coach && !aperto && <>{" "}<button className="linkBtn" onClick={() => setAperto(true)}>{t("Avvisami all'apertura")}</button></>}
        </p>
        {!coach && aperto && <ListaAttesa emailIniziale={email} compatto />}
      </div>
    </div>
  );
}

/* Al posto dell'acquisto, in accesso anticipato. */
function AttesaAcquisto({ coach, emailIniziale, onChiudi }) {
  return (
    <div className="w colonna">
      <button className="indietro" onClick={onChiudi}>{t("← Torna al profilo di")}{" "}{tr(coach.nome)}</button>
      <h1 className="paginaTitolo" style={{ marginBottom: 12 }}>{t("Le prenotazioni apriranno a breve")}</h1>
      <div className="blocco" style={{ marginBottom: 40 }}>
        <p className="nota" style={{ marginTop: 0 }}>{t("CORDA Racing Academy è in accesso anticipato: i coach stanno preparando profilo, agenda e offerte. Lascia la tua email e ti scriviamo quando puoi comprare le ore con")}{" "}{tr(coach.nome)}.</p>
        <ListaAttesa emailIniziale={emailIniziale} coachId={coach.live ? String(coach.id) : ""} />
      </div>
    </div>
  );
}

/* Cancellazione dell'account, in fondo al profilo (pilota e coach).
   Prima dice cosa manca da sistemare (ore, sessioni, compensi), poi chiede
   la password. Le regole stanno sul server: qui si chiede e si mostra. */
function EliminaAccount() {
  const [aperto, setAperto] = useState(false);
  const [stato, setStato] = useState(anyOf(null));
  const [password, setPassword] = useState("");
  const [rinuncia, setRinuncia] = useState(false);
  const [errore, setErrore] = useState(anyOf(null));
  const [invio, setInvio] = useState(false);
  if (!modoLive) return null;
  const apri = async () => {
    setAperto(true); setErrore(null); setStato(null);
    try { setStato(await api("GET", "/api/io/eliminazione")); } catch (e) { setErrore(e); }
  };
  const elimina = async () => {
    setInvio(true); setErrore(null);
    try {
      await api("POST", "/api/io/elimina", { corpo: { password, rinuncia_credito: rinuncia } });
      salvaToken(null);
      window.dispatchEvent(new Event("corda-account-eliminato"));
    } catch (e) { setErrore(e); setInvio(false); }
  };
  const euroTxt = (c) => (c / 100).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const blocchi = anyOf([]);
  if (stato) {
    if (stato.sessioni > 0) blocchi.push([t("Hai ancora {0} sessioni prenotate o da confermare.", stato.sessioni), t("Cancella le sessioni future e conferma quelle già svolte.")]);
    if (stato.pagamenti > 0) blocchi.push([t("C'è un pagamento ancora in corso."), t("Aspetta qualche minuto che il pagamento si chiuda.")]);
    if (stato.ore > 0) blocchi.push([t("Hai ancora {0} ore pagate e non usate.", stato.ore), t("Chiedi il rimborso delle ore dal tuo percorso, nella sezione di ogni coach.")]);
    if (stato.allievi > 0) blocchi.push([t("{0} allievi hanno ancora ore pagate con te.", stato.allievi), t("Scrivi loro di usarle o di chiederne il rimborso dal loro percorso.")]);
    if (stato.compenso_cents > 0 || stato.trasferimenti > 0) blocchi.push([t("Devi ancora ricevere {0} € di compensi.", euroTxt(stato.compenso_cents)), t("Il trasferimento parte da solo entro 3 giorni lavorativi: aspetta che arrivi.")]);
  }
  return (
    <section className="eliminaAccount" aria-labelledby="elimina-titolo">
      <h2 id="elimina-titolo">{t("Elimina account")}</h2>
      {!aperto ? (
        <>
          <p className="nota">{t("Cancella il tuo account e i tuoi dati personali. Non si può annullare.")}</p>
          <button className="b b-distr" onClick={apri}>{t("Elimina account")}</button>
        </>
      ) : (
        <>
          {!stato && !errore && <p className="nota">{t("Controllo in corso…")}</p>}
          {stato && blocchi.length > 0 && (
            <div className="notaBox ambra">
              <p><b>{t("Prima di eliminare l'account:")}</b></p>
              <ul>{blocchi.map(([cosa, azione], i) => <li key={i}>{cosa}{" "}{azione}</li>)}</ul>
            </div>
          )}
          {stato && blocchi.length === 0 && (
            <>
              <div className="notaBox">
                <p><b>{t("Cosa succede:")}</b></p>
                <ul>
                  <li>{t("Esci subito da tutti i dispositivi e non puoi più accedere con questa email.")}</li>
                  <li>{t("Cancelliamo nome, email, profilo, messaggi che hai scritto, note, compiti e file caricati.")}</li>
                  <li>{t("Conserviamo solo, in forma anonima, i dati dei pagamenti che la legge ci chiede di tenere per la contabilità.")}</li>
                  <li>{t("Ti mandiamo un'email di conferma.")}</li>
                </ul>
              </div>
              {stato.credito_cents > 0 && (
                <label className="accettaTermini" style={{ marginTop: 12 }}>
                  <input type="checkbox" checked={rinuncia} onChange={(e) => setRinuncia(e.target.checked)} />
                  <span>{t("Hai {0} € di credito CORDA: rinuncio al credito, che andrà perso.", euroTxt(stato.credito_cents))}</span>
                </label>
              )}
              <div className="campo" style={{ marginTop: 14 }}>
                <label htmlFor="elimina-pw">{t("Per confermare, scrivi la tua password")}</label>
                <input id="elimina-pw" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
            </>
          )}
          {errore && <ErroreBox e={errore} />}
          <div className="eliminaAzioni">
            <button className="b b-ghost" onClick={() => { setAperto(false); setPassword(""); setRinuncia(false); setErrore(null); }}>{t("Annulla")}</button>
            {stato && blocchi.length === 0 && (
              <button className="b b-distr" disabled={invio || !password || (stato.credito_cents > 0 && !rinuncia)} onClick={elimina}>
                {invio ? t("Eliminazione…") : t("Elimina definitivamente")}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function ErroreBox({ e, onChiudi = anyOf(null) }) {
  const campi = e?.dati?.campi;
  return (
    <div className="erroreBox" role="alert">
      <b>{tr(e?.cosa || "Qualcosa è andato storto.")}</b>
      <div>{tr(e?.azione || "Riprova tra poco.")}</div>
      {Array.isArray(campi) && campi.length > 0 && (
        <ul>{campi.slice(0, 5).map((c, i) => <li key={i}><code>{c.campo}</code>: {c.problema}</li>)}</ul>
      )}
      {onChiudi && <button className="chiudiBanner" onClick={onChiudi} aria-label={t("Chiudi")}>×</button>}
    </div>
  );
}

function Caricamento({ testo = "" }) {
  return <div className="w" style={{ padding: "64px 0", textAlign: "center", color: "var(--grigio2)" }} aria-busy="true">{testo || t("Caricamento…")}</div>;
}

/* Pagina aperta dal link in fondo alle email di invito (?promemoria=…):
   spegne o riaccende i promemoria senza accedere. Le email di servizio
   (sessioni, pagamenti, sicurezza) arrivano comunque. */
function GestionePromemoria({ token, fatto }) {
  const [attivi, setAttivi] = useState(anyOf(null));
  const [errore, setErrore] = useState(anyOf(null));
  const [invio, setInvio] = useState(false);
  const cambia = async (v) => {
    setErrore(null); setInvio(true);
    try { const r = await api("POST", "/api/promemoria", { corpo: { token, attivi: v } }); setAttivi(r.attivi); }
    catch (e) { setErrore(e); } finally { setInvio(false); }
  };
  return (
    <div className="auth">
      <div className="authbox">
        <h2 style={{ fontSize: 28 }}>{t("Promemoria via email")}</h2>
        {attivi === null && <p className="nota">{t("Vuoi smettere di ricevere i promemoria di CORDA (profilo da completare, ore da usare, consigli)? Le email importanti su sessioni, pagamenti e sicurezza continueranno ad arrivare.")}</p>}
        {attivi === false && <div className="notaBox" role="status"><p>{t("Fatto: non ti mandiamo più promemoria. Le email su sessioni, pagamenti e sicurezza continuano ad arrivare.")}</p></div>}
        {attivi === true && <div className="notaBox" role="status"><p>{t("Promemoria riattivati.")}</p></div>}
        {errore && <ErroreBox e={errore} />}
        {attivi !== false
          ? <button className="b b-blu b-lg" style={{ width: "100%", marginTop: 8 }} disabled={invio} onClick={() => cambia(false)}>{invio ? t("Attendi…") : t("Non mandarmi più promemoria")}</button>
          : <button className="b b-ghost b-lg" style={{ width: "100%", marginTop: 8 }} disabled={invio} onClick={() => cambia(true)}>{invio ? t("Attendi…") : t("Riattiva i promemoria")}</button>}
        <button className="linkBtn" style={{ marginTop: 14 }} onClick={fatto}>{t("Vai al sito")}</button>
      </div>
    </div>
  );
}

/* Pagina aperta dal link dell'email di recupero (?reimposta=…). */
function ReimpostaPassword({ token, fatto }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [errore, setErrore] = useState(anyOf(null));
  const [invio, setInvio] = useState(false);
  const [ok, setOk] = useState(false);
  const diverse = pw2 !== "" && pw !== pw2;
  const salva = async () => {
    setErrore(null); setInvio(true);
    try { await api("POST", "/api/auth/reimposta", { corpo: { token, password: pw } }); setOk(true); }
    catch (e) { setErrore(e); } finally { setInvio(false); }
  };
  return (
    <div className="auth">
      <div className="authbox">
        <h2 style={{ fontSize: 28 }}>{t("Scegli una nuova password")}</h2>
        {ok ? (
          <>
            <div className="notaBox" role="status"><p>{t("Password cambiata. Per sicurezza abbiamo chiuso le sessioni aperte sugli altri dispositivi.")}</p></div>
            <button className="b b-blu b-lg" style={{ width: "100%" }} onClick={fatto}>{t("Accedi")}</button>
          </>
        ) : (
          <>
            <div className="campo">
              <label htmlFor="np1">{t("Nuova password (almeno 10 caratteri)")}</label>
              <input id="np1" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
            </div>
            <div className="campo">
              <label htmlFor="np2">{t("Ripeti la password")}</label>
              <input id="np2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
              {diverse && <div style={{ fontSize: 12.5, color: "var(--distr2)", marginTop: 4 }}>{t("Le due password non coincidono.")}</div>}
            </div>
            {errore && <ErroreBox e={errore} />}
            <button className="b b-blu b-lg" style={{ width: "100%", marginTop: 8 }} disabled={invio || pw.length < 10 || pw !== pw2} onClick={salva}>
              {invio ? t("Attendi…") : t("Salva la nuova password")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/* Chat pilota–coach sul server. Si aggiorna da sola ogni 5 secondi finché è
   aperta (niente notifiche push per ora). */
function ChatLive({ coachId, pilotaId, io, nomeAltro, chiudi, etichetta = anyOf(null) }) {
  const [msg, setMsg] = useState(anyOf(null));
  const [testo, setTesto] = useState("");
  const [errore, setErrore] = useState(anyOf(null));
  const [invio, setInvio] = useState(false);
  const fondo = useRef(anyOf(null));
  const url = `/api/chat/${coachId}/${pilotaId}`;
  const ultimo = useRef(0);
  const scarica = async () => {
    const nuovi = await api("GET", `${url}?dopo=${ultimo.current}`);
    if (nuovi.length) {
      ultimo.current = Number(nuovi[nuovi.length - 1].id);
      setMsg((prev) => [...(prev || []), ...nuovi]);
    } else setMsg((prev) => prev || []);
  };
  useEffect(() => {
    let vivo = true;
    ultimo.current = 0; setMsg(null);
    scarica().catch((e) => vivo && setErrore(e));
    const id = window.setInterval(() => { if (!document.hidden) scarica().catch(() => {}); }, 5000);
    return () => { vivo = false; window.clearInterval(id); };
  }, [coachId, pilotaId]);
  useEffect(() => { fondo.current?.scrollIntoView({ block: "end" }); }, [msg?.length]);
  const manda = async () => {
    const t_ = testo.trim();
    if (!t_) return;
    setInvio(true); setErrore(null);
    try { await api("POST", url, { corpo: { testo: t_ } }); setTesto(""); await scarica(); }
    catch (e) { setErrore(e); } finally { setInvio(false); }
  };
  const ora = (iso) => { const d = new Date(iso); return `${fmtData(dataIso(d))} · ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  return (
    <div className="w colonna">
      <button className="indietro" onClick={chiudi}>{t("← Indietro")}</button>
      <div className="paginaTesta"><h1 className="paginaTitolo">{t("Chat con {0}", nomeAltro || "")}</h1>{etichetta}</div>
      <div className="blocco chatLive" aria-live="polite">
        {!msg && <p className="nota" aria-busy="true">{t("Caricamento…")}</p>}
        {msg && msg.length === 0 && <VuotoEsplicito>{t("Ancora nessun messaggio. Scrivi tu il primo.")}</VuotoEsplicito>}
        {(msg || []).map((m) => (
          <div key={m.id} className="chatMsg" data-mio={m.autore_id === io ? "1" : "0"}>
            <div className="chatBolla">{m.testo}</div>
            <div className="chatOra">{tr(ora(m.creato_il))}</div>
          </div>
        ))}
        <div ref={fondo} />
      </div>
      {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
      <div className="campo" style={{ marginTop: 12 }}>
        <label htmlFor="chatTesto">{t("Messaggio")}</label>
        <textarea id="chatTesto" value={testo} maxLength={4000} onChange={(e) => setTesto(e.target.value)} />
      </div>
      <button className="b b-blu b-lg" style={{ width: "100%", marginBottom: 40 }} disabled={invio || !testo.trim()} onClick={manda}>{invio ? t("Invio…") : t("Invia")}</button>
    </div>
  );
}

/* Pannello di amministrazione: candidature, segnalazioni, pagamenti. */
/* Guadagni di CORDA: i numeri arrivano dal server (registro dei movimenti e
   costi letti da Stripe); qui si mostrano soltanto. */
function GuadagniCorda({ g, eur }) {
  const pct = (bp) => `${tr((bp / 100).toLocaleString(locale(), { maximumFractionDigits: 1 }))}%`;
  const margine = (x) => (x.incassato > 0 ? `${tr(((x.netto / x.incassato) * 100).toLocaleString(locale(), { maximumFractionDigits: 1 }))}%` : "—");
  const righe = [
    { k: "incassato", et: t("Pagato dai piloti"), f: (x) => eur(x.incassato), tenue: true },
    { k: "commissioni", et: t("Commissioni sulle sessioni svolte ({0})", (g.commissione_scaglioni || [{ bp: g.commissione_bp }]).map((x) => pct(x.bp)).join(" → ")), f: (x) => eur(x.commissioni) },
    { k: "servizio", et: t("Costi di servizio pagati dai piloti ({0})", pct(g.costo_servizio_bp ?? 0)), f: (x) => eur(x.servizio ?? 0) },
    { k: "trattenute", et: t("Trattenute sui rimborsi"), f: (x) => eur(x.trattenute) },
    { k: "abbonamenti", et: t("Abbonamenti alla telemetria"), f: (x) => eur(x.abbonamenti ?? 0) },
    { k: "ricavi", et: t("Ricavi CORDA"), f: (x) => eur(x.ricavi), forte: true },
    { k: "costi", et: t("Costi Stripe sui pagamenti"), f: (x) => `− ${eur(x.costi_stripe)}` },
    { k: "netto", et: t("Guadagno netto"), f: (x) => eur(x.netto), forte: true, netto: true },
    { k: "margine", et: t("Margine sul pagato"), f: margine, tenue: true },
  ];
  return (
    <>
      <div className="stit"><span>{t("Guadagni CORDA")}</span></div>
      <div className="blocco">
        <div className="tabGuad" role="table" aria-label={t("Guadagni CORDA")}>
          <div className="tabGuadRiga tabGuadTesta" role="row">
            <span role="columnheader"></span><span role="columnheader">{t("Questo mese")}</span><span role="columnheader">{t("Totale")}</span>
          </div>
          {righe.map((r) => (
            <div key={r.k} className="tabGuadRiga" role="row" data-forte={r.forte ? "1" : "0"} data-tenue={r.tenue ? "1" : "0"}>
              <span role="rowheader">{r.et}</span>
              {[g.mese, g.totale].map((x, i) => (
                <b key={i} role="cell" className="mn" style={r.netto ? { color: x.netto < 0 ? "var(--distr2)" : "var(--verde)" } : undefined}>{r.f(x)}</b>
              ))}
            </div>
          ))}
        </div>
        <p className="nota">{t("Prima di tasse e costi fissi (server, commercialista…). La commissione diventa guadagno quando la sessione è svolta; costo di servizio e costo Stripe arrivano subito all'acquisto. Il costo di servizio torna al pilota solo se chiede il recesso entro 14 giorni.")}</p>
        {g.costi_stimati > 0 && (
          <p className="nota">{g.costi_stimati === 1
            ? t("1 costo Stripe è stimato (1,5% + 0,25 €): diventa esatto appena Stripe lo rende disponibile.")
            : t("{0} costi Stripe sono stimati (1,5% + 0,25 €): diventano esatti appena Stripe li rende disponibili.", g.costi_stimati)}</p>
        )}
        {g.costi_stimati_abbonamenti > 0 && <p className="nota">{t("Il costo Stripe degli abbonamenti è stimato (1,5% + 0,25 € a pagamento).")}</p>}
      </div>
      <div className="blocco" style={{ marginTop: 10 }}>
        <div className="riga"><span>{t("Ore pagate non ancora svolte")}</span><b className="mn">{t("{0} ore", g.in_attesa.ore)} · {eur(g.in_attesa.valore)}</b></div>
        <div className="riga"><span>{t("Commissione prevista quando saranno svolte")}</span><b className="mn">≈ {eur(g.in_attesa.commissione_prevista)}</b></div>
        <p className="nota">{t("Non è ancora guadagno: il pilota può ancora usare queste ore o farsele rimborsare.")}</p>
      </div>
    </>
  );
}

/* L'amministratore elimina un account dall'email (per esempio su richiesta
   scritta a info@). Stesse regole della cancellazione dal profilo. */
function AdminEliminaAccount({ invio, azione }) {
  const [email, setEmail] = useState("");
  const [rinuncia, setRinuncia] = useState(false);
  const vai = () => {
    if (!window.confirm(t("Eliminare l'account {0}? Non si può annullare.", email.trim()))) return;
    azione(async () => { await api("POST", "/api/admin/utenti/elimina", { corpo: { email: email.trim(), rinuncia_credito: rinuncia } }); setEmail(""); setRinuncia(false); },
      t("Account eliminato: dati personali cancellati ed email di conferma inviata."));
  };
  return (
    <>
      <div className="stit"><span>{t("Elimina un account")}</span></div>
      <div className="blocco" style={{ padding: 16 }}>
        <p className="nota" style={{ marginTop: 0 }}>{t("Se qualcuno chiede di cancellare l'account ma non riesce a farlo dal profilo. Se ha ancora ore, sessioni o compensi in sospeso, il sito ti dice cosa manca.")}</p>
        <div className="campo"><label htmlFor="adm-el">{t("Email dell'account")}</label>
          <input id="adm-el" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <label className="accettaTermini"><input type="checkbox" checked={rinuncia} onChange={(e) => setRinuncia(e.target.checked)} />
          <span>{t("La persona rinuncia all'eventuale credito CORDA residuo")}</span></label>
        <button className="b b-distr" style={{ marginTop: 10, minHeight: 44 }} disabled={invio || !email.includes("@")} onClick={vai}>{t("Elimina account")}</button>
      </div>
    </>
  );
}

function AdminLive() {
  const [d, setD] = useState(anyOf(null));
  const [errore, setErrore] = useState(anyOf(null));
  const [esito, setEsito] = useState("");
  const [invio, setInvio] = useState(false);
  const carica = async () => {
    try {
      const [candidature, contestazioni, riepilogo, guadagni, segnalazioni] = await Promise.all([
        api("GET", "/api/admin/candidature"), api("GET", "/api/admin/contestazioni"), api("GET", "/api/admin/riepilogo"),
        api("GET", "/api/admin/guadagni"), api("GET", "/api/admin/segnalazioni")]);
      setD({ candidature, contestazioni, riepilogo, guadagni, segnalazioni });
    } catch (e) { setErrore(e); }
  };
  useEffect(() => { carica(); }, []);
  const azione = async (fn, msg) => {
    setInvio(true); setErrore(null); setEsito("");
    try { await fn(); setEsito(msg); await carica(); } catch (e) { setErrore(e); } finally { setInvio(false); }
  };
  const eur = (c) => `${(Number(c) / 100).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
  const quando = (iso) => { const x = new Date(iso); return `${fmtData(dataIso(x))} · ${String(x.getHours()).padStart(2, "0")}:${String(x.getMinutes()).padStart(2, "0")}`; };
  const STATO = { pagato: t("pagato"), in_attesa: t("in attesa"), fallito: t("fallito"), annullato: t("annullato") };
  if (!d && !errore) return <Caricamento />;
  return (
    <div className="w colonna">
      <div className="paginaTesta"><h1 className="paginaTitolo">{t("Amministrazione")}</h1></div>
      {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
      {esito && <div className="notaBox" role="status"><p>{esito}</p></div>}
      {d && (
        <>
          <div className="stit"><span>{t("In breve")}</span></div>
          <div className="blocco">
            <div className="riga"><span>{t("Piloti / coach registrati")}</span><b className="mn">{d.riepilogo.utenti.piloti} / {d.riepilogo.utenti.coach}</b></div>
            {d.riepilogo.lista_attesa && (
              <div className="riga"><span>{t("Iscritti alla lista d'attesa")}</span>
                <b className="mn">{d.riepilogo.lista_attesa.totale}{" "}<span className="nn">{t("· +{0} negli ultimi 7 giorni", d.riepilogo.lista_attesa.settimana)}{d.riepilogo.lista_attesa.da_avvisare < d.riepilogo.lista_attesa.totale ? ` · ${t("{0} già avvisati", d.riepilogo.lista_attesa.totale - d.riepilogo.lista_attesa.da_avvisare)}` : ""}</span></b></div>
            )}
            <div className="riga"><span>{t("Incassato con Stripe")}</span><b className="mn">{eur(d.riepilogo.totali.incassato)}</b></div>
            <div className="riga"><span>{t("Compensi maturati dai coach")}</span><b className="mn">{eur(d.riepilogo.totali.maturato_coach)}</b></div>
            <div className="riga"><span>{t("Trasferiti ai coach")}</span><b className="mn">{eur(d.riepilogo.totali.trasferito_coach)}</b></div>
            {d.riepilogo.trasferimenti.filter((x) => x.stato !== "eseguito").map((x) => (
              <div className="riga" key={x.stato} style={{ color: "var(--distr2)" }}><span>{t("Trasferimenti {0}", x.stato)}</span><b className="mn">{x.n} · {eur(x.importo)}</b></div>
            ))}
          </div>

          <GuadagniCorda g={d.guadagni} eur={eur} />

          <div className="stit"><span>{t("Candidature da valutare")}</span><span>{d.candidature.length}</span></div>
          <div className="blocco">
            {d.candidature.length === 0 && <VuotoEsplicito>{t("Nessuna candidatura in attesa.")}</VuotoEsplicito>}
            {d.candidature.map((c) => (
              <div className="riga" key={c.id} style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
                <span><b>{c.nome}</b> <span className="nn">· {c.email} · {c.paese}</span></span>
                {c.bio && <span className="nota" style={{ marginTop: 0 }}>{c.bio}</span>}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button className="b b-blu" disabled={invio} onClick={() => azione(() => api("POST", `/api/admin/coach/${c.id}/candidatura`, { corpo: { esito: "approvata" } }), t("Candidatura di {0} approvata: il profilo è visibile ai piloti.", c.nome))}>{t("Approva")}</button>
                  <button className="b b-ghost" disabled={invio} onClick={() => azione(() => api("POST", `/api/admin/coach/${c.id}/candidatura`, { corpo: { esito: "respinta" } }), t("Candidatura di {0} respinta.", c.nome))}>{t("Respingi")}</button>
                </div>
              </div>
            ))}
          </div>

          <div className="stit"><span>{t("Segnalazioni da risolvere")}</span><span>{d.contestazioni.length}</span></div>
          <div className="blocco">
            {d.contestazioni.length === 0 && <VuotoEsplicito>{t("Nessuna segnalazione aperta.")}</VuotoEsplicito>}
            {d.contestazioni.map((c) => (
              <div className="riga" key={c.id} style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
                <span><b>{tr(quando(c.inizio))}</b> <span className="nn">· {t("pilota")} {c.pilota_nome} · {t("coach")} {c.coach_nome}</span></span>
                <span className="nota" style={{ marginTop: 0 }}>{c.motivo || t("Coach non presentato")}</span>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button className="b b-blu" disabled={invio} onClick={() => azione(() => api("POST", `/api/admin/contestazioni/${c.sessione_id}`, { corpo: { esito: "favore_pilota" }, idempotente: true }), t("Risolta a favore del pilota: l'ora gli è stata restituita."))}>{t("Ha ragione il pilota")}</button>
                  <button className="b b-ghost" disabled={invio} onClick={() => azione(() => api("POST", `/api/admin/contestazioni/${c.sessione_id}`, { corpo: { esito: "favore_coach" }, idempotente: true }), t("Risolta a favore del coach: la sessione vale come svolta."))}>{t("Ha ragione il coach")}</button>
                </div>
              </div>
            ))}
          </div>

          <ContenutiSegnalati lista={d.segnalazioni} invio={invio} azione={azione} />
          <VerificaArchivio />
          <AdminEliminaAccount invio={invio} azione={azione} />

          <div className="stit"><span>{t("Ultimi acquisti")}</span></div>
          <div className="blocco" style={{ marginBottom: 40 }}>
            {d.riepilogo.acquisti.length === 0 && <VuotoEsplicito>{t("Ancora nessun acquisto.")}</VuotoEsplicito>}
            {d.riepilogo.acquisti.map((a) => (
              <div className="riga" key={a.id}>
                <span>{tr(quando(a.creato_il))} · {a.pilota_nome} → {a.coach_nome} · {t("{0} ore", a.ore)}</span>
                <span className="mn">{eur(a.prezzo_cents)} · {tr(STATO[a.stato] || a.stato)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Login({ ruolo, setRuolo, entra, accedi = anyOf(null), registraPilota = anyOf(null), vaiCandidatura = anyOf(null), nuovoIniziale = false }) {
  // modalità live: credenziali vere, controllate dal server
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nome, setNome] = useState("");
  const [nuovo, setNuovo] = useState(nuovoIniziale);
  const [accetto, setAccetto] = useState(false);
  const [errore, setErrore] = useState(anyOf(null));
  const [invio, setInvio] = useState(false);
  const [recupero, setRecupero] = useState(false); // modulo "password dimenticata"
  const [recuperoInviato, setRecuperoInviato] = useState("");
  const chiediRecupero = async () => {
    setErrore(null); setInvio(true);
    try { const r = await api("POST", "/api/auth/recupero", { corpo: { email } }); setRecuperoInviato(r.messaggio); }
    catch (e) { setErrore(e); } finally { setInvio(false); }
  };
  const invia = async () => {
    if (!modoLive) return entra();
    setErrore(null); setInvio(true);
    try {
      if (nuovo && !accetto) throw { cosa: t("Per creare l'account devi accettare i Termini di servizio."), azione: t("Spunta la casella sotto la password.") };
      if (nuovo) await registraPilota({ nome, email, password });
      else await accedi({ email, password });
    } catch (e) { setErrore(e); } finally { setInvio(false); }
  };
  if (recupero)
    return (
      <div className="auth">
        <div className="authbox">
          <h2 style={{ fontSize: 28 }}>{t("Password dimenticata")}</h2>
          {recuperoInviato ? (
            <div className="notaBox" role="status"><p>{t("Se l'indirizzo è registrato, riceverai un'email con il link per reimpostare la password. Il link vale 60 minuti.")}</p></div>
          ) : (
            <>
              <p className="nota" style={{ marginTop: 0 }}>{t("Scrivi l'email del tuo account: ti mandiamo un link per sceglierne una nuova.")}</p>
              <div className="campo">
                <label htmlFor="emr">{t("Email")}</label>
                <input id="emr" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
                       onKeyDown={(e) => { if (e.key === "Enter") chiediRecupero(); }} />
              </div>
              {errore && <ErroreBox e={errore} />}
              <button className="b b-blu b-lg" style={{ width: "100%", marginTop: 8 }} disabled={invio || !email.includes("@")} onClick={chiediRecupero}>
                {invio ? t("Attendi…") : t("Mandami il link")}
              </button>
            </>
          )}
          <button className="b b-ghost" style={{ width: "100%", marginTop: 8 }} onClick={() => { setRecupero(false); setRecuperoInviato(""); setErrore(null); }}>{t("← Torna all'accesso")}</button>
        </div>
      </div>
    );

  return (
    <div className="auth">
      <div className="authbox">
        <h2 style={{ fontSize: 28 }}>
          {ruolo === "coach" ? t("Accedi all'area coach") : modoLive && nuovo ? t("Crea il tuo account pilota") : t("Accedi come pilota")}
        </h2>

        <div className="tabs">
          {["pilota", "coach"].map((r) => (
            <button key={r} data-r={r} data-on={ruolo === r ? "1" : "0"} onClick={() => setRuolo(r)}>
              {r === "pilota" ? t("Sono un pilota") : t("Sono un coach")}
            </button>
          ))}
        </div>

        <div className="campo">
          <label htmlFor="em">{t("Email")}</label>
          <input id="em" type="email" placeholder={t("nome@email.it")} autoComplete="email"
                 value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="pw">{t("Password")}</label>
          <input id="pw" type="password" placeholder="••••••••" autoComplete={nuovo ? "new-password" : "current-password"}
                 value={password} onChange={(e) => setPassword(e.target.value)}
                 onKeyDown={(e) => { if (e.key === "Enter") invia(); }} />
        </div>
        {modoLive && nuovo && ruolo === "pilota" && (
          <div className="campo">
            <label htmlFor="nm">{t("Nome e cognome")}</label>
            <input id="nm" autoComplete="name" value={nome} onChange={(e) => setNome(e.target.value)} />
            <div style={{ fontSize: 12, color: "var(--grigio2)", marginTop: 4 }}>{t("Almeno 10 caratteri per la password.")}</div>
          </div>
        )}
        {modoLive && nuovo && ruolo === "pilota" && <AccettaTermini ok={accetto} setOk={setAccetto} />}
        {errore && <ErroreBox e={errore} />}

        <button className={ruolo === "coach" ? "b b-rosso b-lg" : "b b-blu b-lg"} disabled={invio}
                style={{ width: "100%", marginTop: 8 }} onClick={invia}>
          {invio ? t("Attendi…") : modoLive && nuovo ? t("Crea account") : t("Entra")}
        </button>
        {modoLive && !nuovo && (
          <button className="apri" style={{ marginTop: 10, minHeight: 44 }} onClick={() => { setRecupero(true); setErrore(null); }}>{t("Password dimenticata?")}</button>
        )}
        {modoLive && ruolo === "pilota" && (
          <button className="b b-ghost" style={{ width: "100%", marginTop: 8 }} onClick={() => { setNuovo(!nuovo); setErrore(null); }}>
            {nuovo ? t("Hai già un account? Accedi") : t("Non hai un account? Creane uno")}
          </button>
        )}
        {modoLive && ruolo === "coach" && (
          <button className="b b-ghost" style={{ width: "100%", marginTop: 8 }} onClick={vaiCandidatura}>{t("Non sei ancora coach? Candidati")}</button>
        )}

        <div className="hintbox">
          {ruolo === "coach"
            ? t("Al primo accesso ti chiediamo di collegare l'account iRacing per verificare licenza e iRating. Senza verifica il profilo non è pubblicabile.")
            : t("Al primo accesso colleghiamo il tuo account iRacing e congeliamo il tuo iRating come punto zero. È da lì che si misura tutto quello che viene dopo.")}
        </div>
        {!modoLive && <div style={{ marginTop: 16, fontSize: 12.5, color: "var(--grigio2)" }}>{t("Demo: premi Entra, non serve nessuna credenziale.")}</div>}
      </div>
    </div>
  );
}

/* ------------------------------- AREA PILOTA ------------------------------- */

/* Statistiche sull'iRating guadagnato dagli allievi (classifica coach, curve,
   fasce, Consigliato/Avviso, "I miei risultati"): servono le API di iRacing,
   che oggi non danno accesso a nuovi siti. Finché è false i piloti scelgono
   il coach dal suo iRating, dichiarato da lui e aggiornabile dal profilo.
   Quando iRacing riapre e l'integrazione c'è, si rimette a true. */
const STAT_ALLIEVI = false;
const irTesto = (n) => (n ? Number(n).toLocaleString(locale()) : "—");

// ---- calendari di stagione (dati in src/calendari.ts) ----
const CLASSI_LICENZA = ["R", "D", "C", "B", "A"];
const PROSSIMA_STAGIONE = "2027 Season 2"; // annunciata, calendario non ancora pubblicato
const stagioneDi = (k) => CALENDARI.find((x) => x.k === k) || stagioneInCorso();
const dataBreve = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(locale(), { day: "numeric", month: "short" });
// l'indice della settimana in corso (l'ultima già iniziata), -1 se la serie non è ancora partita
function settimanaInCorso(serie, oggiIso = dataIso(new Date())) {
  let i = -1;
  serie.sett.forEach(([, data], j) => { if (data <= oggiIso) i = j; });
  return i;
}

/* Select delle serie di una stagione, raggruppate per licenza come nel
   calendario ufficiale. cat restringe a ruote coperte/scoperte. */
function SelectSerie({ id, stagione, cat = "tutte", value, onChange, vuota = t("Tutte le serie"), escludi = anyOf([]) }) {
  const serie = stagione.serie.filter((x) => (cat === "tutte" || x.cat === cat) && !escludi.includes(x.id));
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{tr(vuota)}</option>
      {CLASSI_LICENZA.map((cl) => {
        const del = serie.filter((x) => x.classe === cl);
        return del.length > 0 && (
          <optgroup key={cl} label={cl === "R" ? t("Licenza Rookie") : t("Licenza {0}", cl)}>
            {del.map((x) => <option key={x.id} value={x.id}>{tr(x.nome)}</option>)}
          </optgroup>
        );
      })}
    </select>
  );
}

/* Le settimane di una serie: in evidenza quella in corso, il resto a richiesta. */
function CalendarioSerie({ serie }) {
  const ora = settimanaInCorso(serie);
  const corrente = ora >= 0 ? serie.sett[ora] : null;
  return (
    <div className="calSerie">
      {corrente ? (
        <p className="calOra"><span className="nn">{t("Settimana")}{" "}{tr(corrente[0])}{" "}{t("· in corso")}</span><b>{tr(corrente[2])}</b></p>
      ) : (
        <p className="calOra"><span className="nn">{t("Parte il")}{" "}{tr(dataBreve(serie.sett[0][1]))}</span><b>{tr(serie.sett[0][2])}</b></p>
      )}
      <details>
        <summary>{t("Tutte le")}{" "}{tr(serie.sett.length)}{" "}{t("settimane")}</summary>
        <ol className="calLista">
          {serie.sett.map(([n, data, pista], j) => (
            <li key={`${n}-${data}`} data-ora={j === ora ? "1" : "0"} data-fatta={j < ora ? "1" : "0"}>
              <span className="mn">S{tr(n)}</span><span className="mn">{tr(dataBreve(data))}</span><span>{tr(pista)}</span>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}

function Cerca({ apri, mia, miaIr, iracingCollegato, setIracingCollegato }) {
  const [cat, setCat] = useState("tutte");
  const [auto, setAuto] = useState(TUTTE);
  const [stagioneK, setStagioneK] = useState(stagioneInCorso().k);
  const [serieId, setSerieId] = useState("");
  const stagione = stagioneDi(stagioneK);
  const serie = stagione.serie.find((x) => x.id === serieId);
  const [obi, setObi] = useState(OBIETTIVI.map((o) => o.k).slice(0, 0));
  const [prezzoMin, setPrezzoMin] = useState(PREZZO_MIN);
  const [prezzoMax, setPrezzoMax] = useState(PREZZO_MAX);
  const [lingua, setLingua] = useState("");
  // solo le lingue che almeno un coach parla: niente opzioni che danno zero risultati
  const lingueDisponibili = ordinaLingue().filter((k) => COACHES.some((c) => (c.lingue || []).includes(k)));

  const cambiaCat = (k) => { setCat(k); setAuto(TUTTE); setSerieId(""); };
  const cambiaSerie = (id) => { setSerieId(id); setAuto(TUTTE); };
  const cambiaStagione = (k) => { setStagioneK(k); setSerieId(""); setAuto(TUTTE); };
  const filtriAttivi = cat !== "tutte" || auto !== TUTTE || serieId !== "" || obi.length > 0 ||
    prezzoMin !== PREZZO_MIN || prezzoMax !== PREZZO_MAX || lingua !== "";
  const azzeraFiltri = () => {
    setCat("tutte"); setAuto(TUTTE); setSerieId(""); setObi([]); setPrezzoMin(PREZZO_MIN); setPrezzoMax(PREZZO_MAX); setLingua("");
  };

  const cambiaPrezzoMin = (v) => setPrezzoMin(Math.min(v, prezzoMax - 1));
  const cambiaPrezzoMax = (v) => setPrezzoMax(Math.max(v, prezzoMin + 1));
  const pctPrezzo = (v) => ((v - PREZZO_MIN) / (PREZZO_MAX - PREZZO_MIN)) * 100;

  const toggleObi = (k) =>
    setObi((prev) => {
      if (prev.includes(k)) return prev.filter((x) => x !== k);
      if (prev.length >= MAX_OBIETTIVI) return prev;
      return [...prev, k];
    });

  const allievoIr = iRAllievo(miaIr, mia);

  const list = [...COACHES]
    .filter((c) => (cat === "tutte" || c.cat.includes(cat)) &&
                   (auto === TUTTE || c.auto.includes(auto)) &&
                   (!serie || c.auto.some((a) => serie.auto.includes(a))) &&
                   (obi.length === 0 || obi.some((o) => c.obiettivi.includes(o))) &&
                   (!lingua || (c.lingue || []).includes(lingua)) &&
                   (c.prezzo >= prezzoMin && c.prezzo <= prezzoMax))
    .sort((a, b) => {
      // senza iR verificato non c'e' una fascia reale su cui ordinare: si
      // ordina sul risultato complessivo (iR mediano), come la classifica in
      // home, invece che su una fascia assunta
      if (!STAT_ALLIEVI) return (b.ir || 0) - (a.ir || 0);
      if (!iracingCollegato) return b.irMed - a.irMed;
      const fa = a.fasce[mia], fb = b.fasce[mia];
      if (fa && !fb) return -1;
      if (!fa && fb) return 1;
      if (fa && fb) return perSett(fb[0], fb[1]) - perSett(fa[0], fa[1]);
      return 0;
    });

  // coach della stessa categoria, in stato Consigliato: l'alternativa da
  // proporre quando un altro coach è troppo lontano dal livello del pilota
  const alternative = (c) =>
    COACHES.filter((x) => x.id !== c.id &&
      x.cat.some((k) => c.cat.includes(k)) &&
      calcolaStato(x, allievoIr, mia) === "consigliato").slice(0, 3);

  return (
    <div className="w cerca">
      <div className="paginaTesta">
        <h1 className="paginaTitolo">{t("Trova il tuo coach")}</h1>
        <span className="paginaConta mn">{tr(list.length)}{" "}{t("coach")}</span>
      </div>

      {!iracingCollegato && STAT_ALLIEVI && (
        <div className="lockbox lockRiga">
          <p>
            <b>{t("Collega iRacing per vedere i coach giusti per la tua fascia.")}</b>{" "}{t("Puoi guardarti intorno anche ora, ma gli stati Consigliato, Neutro e Avviso restano spenti finché l'account non è collegato.")}</p>
          <button className="b b-blu" onClick={() => setIracingCollegato?.(true)}>{t("Collega iRacing")}</button>
        </div>
      )}

      <div className="cercaGrid">
        <aside className="filtri filtriLato" aria-label={t("Filtri")}>
          <div className="fhead">
            <span>{t("Filtri")}</span>
            {filtriAttivi ? <button type="button" className="azzera" onClick={azzeraFiltri}>{t("Azzera")}</button> : STAT_ALLIEVI ? <span>{t("Dati da iRacing")}</span> : null}
          </div>
          <div className="frow">
            <label htmlFor="f0">{t("Categoria")}</label>
            <select id="f0" value={cat} onChange={(e) => cambiaCat(e.target.value)}>
              {CATEGORIE.map((k) => <option key={k.k} value={k.k}>{tr(k.l)}</option>)}
            </select>
          </div>
          <div className="frow">
            <label htmlFor="fl">{t("Lingua del coach")}</label>
            <select id="fl" value={lingua} onChange={(e) => setLingua(e.target.value)}>
              <option value="">{t("Tutte le lingue")}</option>
              {lingueDisponibili.map((k) => <option key={k} value={k}>{nomeLingua(k)}</option>)}
            </select>
          </div>
          <div className="frow">
            <label htmlFor="fs">{t("Serie iRacing")}</label>
            <select aria-label={t("Stagione")} value={stagioneK} onChange={(e) => cambiaStagione(e.target.value)}>
              {CALENDARI.map((x) => <option key={x.k} value={x.k}>{tr(x.nome)}</option>)}
              <option disabled>{tr(PROSSIMA_STAGIONE)}{" "}{t("· in arrivo")}</option>
            </select>
            <SelectSerie id="fs" stagione={stagione} cat={cat} value={serieId} onChange={cambiaSerie} />
            {serie && <CalendarioSerie serie={serie} />}
          </div>
          <div className="frow">
            <label htmlFor="f2">{t("Vettura")}</label>
            <select id="f2" value={auto} onChange={(e) => setAuto(e.target.value)}>
              <option value={TUTTE}>{tr(TUTTE)}</option>
              {serie ? (
                <optgroup label={t("Vetture della serie")}>
                  {serie.auto.map((a) => <option value={a} key={a}>{tr(a)}</option>)}
                </optgroup>
              ) : gruppiDi(cat).map(([nome, vetture], i) => (
                <optgroup label={nome} key={`${nome}-${i}`}>
                  {vetture.map((a) => <option value={a} key={a}>{tr(a)}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="frow">
            <label htmlFor="f3">{t("Obiettivo")}{" "}<span className="nn">{obi.length === 0 ? t("fino a {0}", MAX_OBIETTIVI) : t("{0} di {1}", obi.length, MAX_OBIETTIVI)}</span>
            </label>
            <div className="checkgrid checkLista" id="f3">
              {OBIETTIVI.map((o) => {
                const on = obi.includes(o.k);
                return (
                  <OpzioneCheck key={o.k} checked={on} disabled={!on && obi.length >= MAX_OBIETTIVI}
                                onChange={() => toggleObi(o.k)}>
                    {tr(o.l)}
                  </OpzioneCheck>
                );
              })}
            </div>
          </div>
          <div className="frow">
            <label htmlFor="f4">{t("Prezzo all'ora")}{" "}<span className="nn mn">{tr(prezzoMin.toFixed(0))}–{tr(prezzoMax.toFixed(0))} €</span></label>
            <div className="rangewrap" id="f4">
              <div className="rangetrack" />
              <div className="rangefill" style={{ left: `${pctPrezzo(prezzoMin)}%`, right: `${100 - pctPrezzo(prezzoMax)}%` }} />
              <input type="range" min={PREZZO_MIN} max={PREZZO_MAX} step="0.01" value={prezzoMin}
                     aria-label={t("Prezzo minimo")} onChange={(e) => cambiaPrezzoMin(Number(e.target.value))} />
              <input type="range" min={PREZZO_MIN} max={PREZZO_MAX} step="0.01" value={prezzoMax}
                     aria-label={t("Prezzo massimo")} onChange={(e) => cambiaPrezzoMax(Number(e.target.value))} />
            </div>
          </div>
        </aside>

        <div>
          <p className="nota" style={{ marginTop: 0, marginBottom: 12 }}>
            {!STAT_ALLIEVI ? t("Ordinati per iRating del coach: lo indica lui e lo aggiorna dal suo profilo.")
              : iracingCollegato
              ? t("Ordinati per quanto fanno crescere piloti della tua fascia: chi fa numeri enormi con i principianti non è detto che li faccia con te.")
              : t("Ordinati per iR mediano guadagnato dagli allievi. Collega iRacing per l'ordine nella tua fascia.")}
          </p>

          {list.length === 0 && (
            <div className="blocco">
              <p style={{ margin: 0 }}>{t("Nessun coach con questi filtri.")}</p>
              <button className="b b-ghost" style={{ marginTop: 12 }} onClick={azzeraFiltri}>{t("Azzera i filtri")}</button>
            </div>
          )}

          <div className="torre classifica">
            {list.map((c, i) => {
              const f = iracingCollegato ? c.fasce[mia] : undefined;
              const stato = iracingCollegato ? calcolaStato(c, allievoIr, mia) : "neutro";
              return (
                <div key={c.id} className="classRiga">
                  <button className="cc" onClick={() => apri(c)} data-primo={i === 0 ? "1" : "0"}>
                    <span className="torrePos">{i + 1}</span>
                    <Identita numero={c.numero} foto={c.foto} cat={c.cat[0]} nome={c.nome} banda={anyOf(c).banda || ""} taglia="lg" />
                    <span className="ccCorpo">
                      <span className="ccnome">{tr(c.nome)}</span>
                      {STAT_ALLIEVI
                        ? <span className="ccsub">{t("Licenza")}{" "}{tr(c.lic)} · {tr(c.ir.toLocaleString(locale()))}{" "}{t("iR ·")}{" "}{c.obiettivi.map((k) => OBIETTIVI.find((o) => o.k === k)?.l || k).map(tr).join(", ")}</span>
                        : c.obiettivi.length > 0 && <span className="ccsub">{c.obiettivi.map((k) => OBIETTIVI.find((o) => o.k === k)?.l || k).map(tr).join(", ")}</span>}
                      <LingueCoach c={c} />
                      {STAT_ALLIEVI ? <span className={f ? "fit" : "fit no"}>
                        <span>{f ? <>{t("Con piloti come te")}{" "}<b className="mn">+{tr(f[0])}{" "}{t("iR in")}{" "}{tr(f[1])}{" "}{t("gg")}</b>, {tr(f[2])}{" "}{t("allievi")}</>
                           : iracingCollegato ? t("Nessun dato nella tua fascia") : t("Confronto nella tua fascia: collega iRacing")}</span>
                        {c.patto && <span className="chip p">{t("Patto di risultato")}</span>}
                      </span> : c.auto.length > 0 && <span className="ccsub ccAuto">{c.auto.slice(0, 3).map(tr).join(", ")}{c.auto.length > 3 ? ` +${c.auto.length - 3}` : ""}</span>}
                    </span>
                    <span className="ccDati">
                      {iracingCollegato && <span className={`stato stato-${stato}`}>{tr(STATO_LABEL[stato])}</span>}
                      {STAT_ALLIEVI
                        ? <span className="ccbig mn">+{tr(c.irMed)}<small>{" "}{t("iR in")}{" "}{tr(c.gg)}{" "}{t("gg")}</small></span>
                        : <span className="ccbig mn">{tr(irTesto(c.ir))}<small>{" "}{t("iR")}</small></span>}
                      <span className="prezzo mn">{tr(c.prezzo)} €<small> /h</small></span>
                    </span>
                  </button>

                  {stato === "avviso" && (() => {
                    const alt = alternative(c);
                    return (
                      <div className="notaBox ambra">
                        <p>{t("Lavora di solito con piloti")}{" "}<b>{tr(FASCE_FRASE[c.fasciaDichiarata])}</b>{t(". Potrebbe dare per scontati fondamentali che stai ancora costruendo.")}</p>
                        {alt.length > 0 && (
                          <>
                            <p style={{ marginTop: 8 }}>{t("Questi hanno risultati migliori con piloti come te:")}</p>
                            <div className="altList">
                              {alt.map((a) => <button key={a.id} onClick={() => apri(a)}>{tr(a.nome)}</button>)}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
          {STAT_ALLIEVI && <p className="nota">{t("iR mediano degli allievi dopo la prima sessione, aggiornato dai loro account iRacing.")}</p>}
        </div>
      </div>
    </div>
  );
}

function Scheda({ c, mia, miaIr, iracingCollegato, walletOre, apriAcquistoOre, apriCalendario, chiudi, vaiPercorso, vediCoach, apriChat, nonLettiDi }) {
  const [apri, setApri] = useState(false);
  const f = iracingCollegato ? c.fasce[mia] : undefined;
  const allievoIr = iRAllievo(miaIr, mia);
  const stato = iracingCollegato ? calcolaStato(c, allievoIr, mia) : "neutro";
  const nonLetti = nonLettiDi?.(c.id) || 0;
  const alternative = COACHES.filter((x) => x.id !== c.id &&
    x.cat.some((k) => c.cat.includes(k)) &&
    calcolaStato(x, allievoIr, mia) === "consigliato").slice(0, 3);

  return (
    <div className="w">
      <button className="indietro" onClick={chiudi}>{t("← Torna ai coach")}</button>

      <header className="schedaTesta">
        <Identita numero={c.numero} foto={c.foto} cat={c.cat[0]} nome={c.nome} banda={anyOf(c).banda || ""} taglia="xl" />
        <div className="schedaNome">
          <h1 className="paginaTitolo">{tr(c.nome)}</h1>
          {STAT_ALLIEVI
            ? <div className="ccsub">@{tr(c.tag)}{" "}{t("· licenza")}{" "}{tr(c.lic)} · {tr(c.ir.toLocaleString(locale()))}{" "}{t("iR ·")}{" "}{c.spec.map(tr).join(", ")}</div>
            : c.spec.length > 0 && <div className="ccsub">{c.spec.map(tr).join(", ")}</div>}
          <LingueCoach c={c} className="ccsub schedaLingue" />
        </div>
        <div className="schedaAzioni">
          {iracingCollegato && <span className={`stato stato-${stato}`}>{tr(STATO_LABEL[stato])}</span>}
          <button className="b b-ghost" onClick={() => apriChat?.(c.id)}>{t("Scrivi al coach")}{nonLetti > 0 && <span className="badge">{tr(nonLetti)}</span>}
          </button>
        </div>
      </header>
      {STAT_ALLIEVI ? (
        <div className="schedaKpi">
          <div><b className="mn numero-eroe">+{tr(c.irMed)}</b><span>{t("iR mediani allievi")}</span></div>
          <div><b className="mn">{tr(c.gg)}{" "}{t("gg")}</b><span>{t("tempo mediano")}</span></div>
          <div><b className="mn">{tr(c.tracciati)}</b><span>{t("allievi tracciati")}</span></div>
          <div><b className="mn">{tr(c.prezzo)} €</b><span>{t("all'ora")}</span></div>
        </div>
      ) : (
        <div className="schedaKpi">
          <div><b className="mn numero-eroe">{tr(irTesto(c.ir))}</b><span>{t("iRating")}{c.irAgg ? <>{" · "}{t("aggiornato il")}{" "}{tr(new Date(c.irAgg).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" }))}</> : null}</span></div>
          <div><b className="mn">{tr(c.prezzo)} €</b><span>{t("all'ora")}</span></div>
        </div>
      )}

      <div className="schedaGrid">
      <div className="schedaMain">

      {stato === "avviso" && (
        <div className="notaBox ambra">
          <p>{t("Lavora di solito con piloti")}{" "}<b>{tr(FASCE_FRASE[c.fasciaDichiarata])}</b>{t(". Potrebbe dare per scontati fondamentali che stai ancora costruendo.")}</p>
          {alternative.length > 0 && (
            <>
              <p style={{ marginTop: 8 }}>{t("Questi hanno risultati migliori con piloti come te:")}</p>
              <div className="altList">
                {alternative.map((a) => <button key={a.id} onClick={() => vediCoach(a)}>{tr(a.nome)}</button>)}
              </div>
            </>
          )}
        </div>
      )}

      {modoLive && c.live && <PaginaCoachPubblica coachId={c.id} nome={c.nome} />}

      {STAT_ALLIEVI && <>
      <div className="stit"><span>{t("Risultati allievi · 90 giorni")}</span><span>{t("agg.")}{" "}{tr(c.agg)}</span></div>
      <div className="blocco">
        <div className="metricCurva" style={{ marginTop: 0, borderTop: 0, paddingTop: 0 }}>
          <Spark curva={c.curva} start={c.start} w={600} h={120} />
        </div>
        <div className="ccsm" style={{ marginTop: 10 }}>{t("Mediana per allievo +")}{tr(c.irMed)}{" "}{t("iR in")}{" "}{tr(c.gg)}{" "}{t("giorni,")}{" "}{tr(perSett(c.irMed, c.gg))}{" "}{t("iR a settimana,")}{" "}{tr(c.tracciati)}{" "}{t("allievi.")}</div>
        <p className="nota">{t("Linea grigia: i 30 giorni prima della prima sessione. Linea verde: dopo. Il tratteggio è il giorno in cui è iniziato il coaching.")}</p>
        <button className="apri" onClick={() => setApri(!apri)}>
          {apri ? "▾" : "▸"}{" "}{t("Come calcoliamo questo numero")}</button>
        {apri && (
          <ul className="regole">
            <li>{t("Solo allievi con account iRacing collegato e consenso dato.")}</li>
            <li>{t("Almeno otto gare dopo la prima sessione.")}</li>
            <li>{t("Mediana, non media.")}</li>
            <li>{t("Normalizzato sulla fascia di partenza.")}</li>
            <li>{t("Sotto i tre allievi in una fascia non mostriamo nulla.")}</li>
          </ul>
        )}
      </div>

      <div className="stit"><span>{t("Dove funziona davvero")}</span></div>
      <div className="blocco">
        {FASCE.map((fa) => {
          const d = c.fasce[fa.k];
          const on = iracingCollegato && fa.k === mia;
          return (
            <div className="riga" key={fa.k}
                 style={on ? { background: "var(--violaSoft)", margin: "0 -18px", padding: "10px 18px" } : undefined}>
              <span style={on ? { color: "var(--viola)" } : undefined}>
                {tr(fa.l)} {on && <span className="nn">{t("· la tua fascia")}</span>}
              </span>
              {d
                ? <span><b className="mn">+{tr(d[0])}{" "}{t("iR")}</b> <span className="nn">{t("in")}{" "}{tr(d[1])}{" "}{t("gg ·")}{" "}{tr(d[2])}{" "}{t("allievi")}</span></span>
                : <span className="nn">{t("dato insufficiente")}</span>}
            </div>
          );
        })}
        <p className="nota">
          {!iracingCollegato
            ? t("Collega il tuo account iRacing per vedere il ritmo tipico nella tua fascia.")
            : f
              ? t("Nella tua fascia il ritmo è di {0} iR a settimana su {1} allievi.", perSett(f[0], f[1]), f[2])
              : t("In questa fascia non ha storico: prenoti al buio, il prezzo dovrebbe rifletterlo.")}
        </p>
      </div>

      <div className="stit"><span>{t("Fascia dichiarata dal coach")}</span></div>
      <div className="blocco">
        <p className="nota" style={{ marginTop: 0 }}>{tr(fraseDichiarazione(c))}</p>
      </div>

      </>}

      {c.patto && (
        <>
          <div className="stit"><span>{t("Patto di risultato")}</span></div>
          <div className="blocco" style={{ borderColor: "var(--rosso2)" }}>
            <div className="riga">
              <span>{t("Obiettivo dichiarato dal coach")}</span>
              <b className="mn" style={{ color: "var(--rosso2)" }}>+{tr(c.patto.ir)}{" "}{t("iR in")}{" "}{tr(c.patto.gg)}{" "}{t("giorni")}</b>
            </div>
            <p className="nota">{t("Se non ci arrivi, e hai fatto i compiti e almeno otto gare, la sessione successiva è a carico del coach. Lo decide il sistema sui dati.")}</p>
          </div>
        </>
      )}

      <div className="stit"><span>{t("Come lavora")}</span></div>
      <p style={{ fontSize: 15, color: "var(--grigio)", lineHeight: 1.65 }}>{tr(c.bio)}</p>
      <ol style={{ paddingLeft: 20, marginTop: 14 }}>
        {c.metodo.map((m, i) => (
          <li key={i} style={{ color: "var(--grigio)", fontSize: 14.5, lineHeight: 1.6, marginBottom: 8 }}>{tr(m)}</li>
        ))}
      </ol>
      <div className="chips" style={{ marginTop: 16 }}>
        {c.auto.map((a) => <span className="chip" key={a}>{tr(a)}</span>)}
      </div>

      {STAT_ALLIEVI && c.rec.length > 0 && <div className="stit"><span>{t("Allievi verificati")}</span></div>}
      {STAT_ALLIEVI && c.rec.map((r, i) => (
        <div className="recens" key={i}>
          <div className="recmeta"><span style={{ color: "var(--bianco)" }}>{tr(r.chi)}</span><span>{tr(r.auto)}</span></div>
          <p>{tr(r.txt)}</p>
          <div className="recmeta">
            <span style={{ color: "var(--verde)" }}>+{tr(r.ir)}{" "}{t("iR in")}{" "}{tr(r.gg)}{" "}{t("giorni")}</span>
            <span>{tr(perSett(r.ir, r.gg))}{" "}{t("iR/sett.")}</span>
          </div>
        </div>
      ))}

      </div>
      <aside className="schedaLato" aria-label={t("Acquista e prenota")}>
      <div className="stit"><span>{t("Pacchetti ore")}</span></div>
      <div className="blocco">
        <p className="nota" style={{ marginTop: 0 }}>{t("Con")}{" "}{tr(c.nome)}{" "}{t("non paghi a sessione: compri un pacchetto di ore e le usi quando prenoti. Le ore restano tue finché non le allochi su uno slot.")}</p>
        <div className="offerteGrid">
          {c.offerte.map((o, i) => (
            <div className="offertaCard" key={i}>
              <div className="kval" style={{ fontSize: 26 }}>{tr(o.ore)}{" "}{t("ore")}</div>
              <div className="ccsm">{tr(eur2(o.totale ?? o.prezzo))}{" "}{t("€ totali")}</div>
              {o.servizio > 0 && <div className="ccsm" style={{ fontSize: 11.5 }}>{t("costo di servizio incluso")}</div>}
              <button className="b b-blu" style={{ marginTop: 10, width: "100%" }}
                      onClick={() => apriAcquistoOre?.(c, o)}>{ACCESSO_ANTICIPATO ? t("Avvisami all'apertura") : t("Compra")}</button>
            </div>
          ))}
        </div>
      </div>

      <div className="stit"><span>{t("Alloca ore")}</span></div>
      <div className="blocco">
        <div className="riga">
          <span>{t("Ore disponibili con")}{" "}{tr(c.nome)}</span>
          <b className="mn" style={{ color: walletOre > 0 ? "var(--verde)" : "var(--distr2)" }}>{tr(walletOre)}</b>
        </div>
        {walletOre === 0 ? (
          <p className="nota">{t("Non hai ore con")}{" "}{tr(c.nome)}{t(": le ore comprate da un altro coach non si possono usare qui. Compra un pacchetto qui sopra prima di allocare.")}</p>
        ) : (
          <p className="nota">{t("Scegli uno o più slot da")}{" "}{tr(DURATA_SESSIONE_ORE)}{" "}{t("ora sul calendario di")}{" "}{tr(c.nome)}.</p>
        )}
      </div>
      <div style={{ margin: "16px 0 40px" }}>
        <button className="b b-blu b-lg" style={{ width: "100%" }} disabled={walletOre === 0}
                onClick={() => apriCalendario?.(c)}>
          {walletOre === 0 ? t("Nessuna ora da allocare") : t("Apri il calendario")}
        </button>
      </div>
      </aside>
      </div>
    </div>
  );
}

/* ---------------------------------- CALENDARIO DI ALLOCAZIONE ----------------------------------
   Spende le ore già comprate CON QUESTO COACH allocandole su slot da 1 ora. Due viste sullo
   stesso stato (dataRif + selezionati): griglia settimanale su schermo largo, agenda a giorno
   singolo su mobile — cambia solo il CSS che mostra l'una o l'altra (@media(max-width:640px)),
   cosi' non serve rilevare il viewport in JS e non c'e' rischio di mismatch fra le due viste.
   La disponibilita' del coach passa TUTTA da fasciaDiOrario(): quando esistera' un calendario
   coach vero, si sostituisce quella funzione e questo componente non cambia. */
function CalendarioAllocazione({ coach: c, walletOre, prenotazioni, fusoPilota, onConferma, chiudi, vaiPercorso, disponibilita }) {
  const [dataRif, setDataRif] = useState(() => new Date());
  // sul telefono si vedono solo le ore prenotabili; le altre a richiesta
  const [tutteLeOre, setTutteLeOre] = useState(false);
  const [selezionati, setSelezionati] = useState(anyOf([])); // [{ giornoIso, ora }]
  const [motivo, setMotivo] = useState(""); // spiegazione mostrata al tocco di uno slot non selezionabile
  const [step, setStep] = useState("selezione"); // selezione | riepilogo | successo
  const [prenotateOra, setPrenotateOra] = useState(anyOf([])); // congelate al momento della conferma, per lo step "successo"

  const ORE = anyOf([]);
  for (let o = ORA_CALENDARIO_INIZIO; o < ORA_CALENDARIO_FINE; o++) ORE.push(o);

  // live: gli slot liberi li calcola il server (regole, slot aperti/chiusi,
  // sospensioni, sessioni già prese). Qui si tengono solo come insieme di istanti.
  const [liberi, setLiberi] = useState(anyOf(null)); // Set<epoch ms> | null = in caricamento
  const [erroreSlot, setErroreSlot] = useState(anyOf(null));
  const [invio, setInvio] = useState(false);
  const settimanaDa = lunediDellaSettimana(dataRif).getTime();
  useEffect(() => {
    if (!c.live) return;
    let vivo = true;
    setLiberi(null);
    const da = new Date(settimanaDa), a = addGiorni(da, 7);
    api("GET", `/api/coach/${c.id}/calendario?da=${encodeURIComponent(da.toISOString())}&a=${encodeURIComponent(a.toISOString())}`)
      .then((r) => { if (vivo) setLiberi(new Set(r.slot.map((x) => new Date(x).getTime()))); })
      .catch((e) => { if (vivo) { setErroreSlot(e); setLiberi(new Set()); } });
    return () => { vivo = false; };
  }, [c.id, settimanaDa, step]);

  // stato di un singolo slot — un solo punto di verita' per griglia e agenda,
  // cosi' le due viste non possono disallinearsi fra loro
  function statoSlot(giornoJs, ora) {
    if (slotPassato(giornoJs, ora)) return "passato";
    // Se il coach ha una disponibilità vera (regole + slot aperti/chiusi a
    // mano + periodo di stop, gestita dalla sua Agenda) si legge quella: è
    // il punto che il commento in cima a fasciaDiOrario prevedeva di
    // sostituire. Senza, si ricade sulle fasce dichiarate come prima.
    if (c.live) {
      const ms = new Date(giornoJs.getFullYear(), giornoJs.getMonth(), giornoJs.getDate(), ora).getTime();
      if (!liberi || !liberi.has(ms)) return "non-disponibile";
    } else if (disponibilita) {
      if (!slotApertoDaRegole(disponibilita, giornoJs, ora)) return "non-disponibile";
    } else {
      const fascia = fasciaDiOrario(giornoJs, ora);
      if (!fascia || !c.fasceOrarie.includes(fascia)) return "non-disponibile";
    }
    if (slotOccupato(prenotazioni, c.id, dataIso(giornoJs), `${String(ora).padStart(2, "0")}:00`)) return "occupato";
    if (selezionati.some((s) => s.giornoIso === dataIso(giornoJs) && s.ora === ora)) return "selezionato";
    return "libero";
  }

  function motivoBlocco(stato, giornoJs) {
    if (stato === "passato") return t("Questo slot è nel passato.");
    if (stato === "occupato") return t("Slot già occupato da un'altra sessione con questo coach.");
    if (stato === "non-disponibile") {
      if (disponibilita && disponibilita.stop && dataIso(giornoJs) >= disponibilita.stop.da && dataIso(giornoJs) <= disponibilita.stop.a)
        return t("{0} non prende prenotazioni dal {1} al {2}.", c.nome, fmtData(disponibilita.stop.da), fmtData(disponibilita.stop.a));
      if (disponibilita || c.live) return t("{0} non ha aperto questo slot nella sua agenda.", c.nome);
      return t("{0} non è disponibile in questa fascia: le sue fasce dichiarate sono {1}.", c.nome, c.fasceOrarie.map(tr).join(", "));
    }
    return "";
  }

  function clickSlot(giornoJs, ora) {
    const stato = statoSlot(giornoJs, ora);
    const giornoIso = dataIso(giornoJs);
    if (stato === "selezionato") {
      setSelezionati((prev) => prev.filter((s) => !(s.giornoIso === giornoIso && s.ora === ora)));
      setMotivo("");
      return;
    }
    if (stato === "libero") {
      // il tetto mensile (TETTO_ORE_MENSILI) e' gia' rispettato per costruzione: walletOre
      // e' un pezzo delle ore disponibili totali, che accreditaOre non fa mai superare il
      // tetto — quindi qui basta il vincolo vero e proprio, il saldo CON QUESTO coach
      if (selezionati.length >= walletOre) {
        setMotivo(
          t("Hai già selezionato {0} {1}: ", selezionati.length, selezionati.length === 1 ? t("ora") : t("ore")) +
          t("è il massimo disponibile con {0} (tetto di {1} ore/mese già rispettato ", c.nome, TETTO_ORE_MENSILI) +
          t("sul totale del tuo portafoglio). Togli uno slot, oppure ricarica per allocarne altri.")
        );
        return;
      }
      setSelezionati((prev) => [...prev, { giornoIso, ora }]);
      setMotivo("");
      return;
    }
    setMotivo(motivoBlocco(stato, giornoJs));
  }

  const confermaPrenotazione = async () => {
    setErroreSlot(null); setInvio(true);
    let ok = false;
    try { ok = await onConferma?.(c, selezionati.map((s) => ({ ...s, oraLabel: `${String(s.ora).padStart(2, "0")}:00` }))); }
    catch (e) { setErroreSlot(e); }
    finally { setInvio(false); }
    if (ok) {
      setPrenotateOra(selezionati);
      setSelezionati([]);
      setStep("successo");
    }
  };

  if (walletOre <= 0)
    return (
      <div className="w">
        <button className="indietro" onClick={chiudi}>{t("← Torna alla scheda")}</button>
        <div className="stit" style={{ marginTop: 10 }}><span>{t("Alloca ore con")}{" "}{tr(c.nome)}</span></div>
        <div className="notaBox distr">
          <p><b>{t("Nessuna ora disponibile con")}{" "}{tr(c.nome)}.</b>{" "}{t("Le ore comprate da un altro coach non si possono usare qui: compra un pacchetto sulla sua scheda per poter allocare uno slot.")}</p>
        </div>
      </div>
    );

  if (step === "successo") {
    const oreTot = prenotateOra.length;
    return (
      <div className="w colonna">
        <Settori attivo={3} etichette={[t("Slot"), t("Riepilogo"), t("Confermato")]} />
        <div className="ok">
          <h2 style={{ fontSize: 24, color: "var(--verde)" }}>{t("Prenotazione confermata")}</h2>
          <p style={{ marginTop: 10 }}>
            {tr(oreTot)} {oreTot === 1 ? t("slot allocato") : t("slot allocati")}{" "}{t("con")}{" "}{tr(c.nome)}{t(". Le sessioni sono ora in \"Prossime sessioni di coaching\" e nel calendario unico. Il saldo con")}{" "}{tr(c.nome)}{" "}{t("è sceso di")}{" "}{tr(oreTot)}
            {oreTot === 1 ? t(" ora") : t(" ore")}.
          </p>
          <ul className="regole" style={{ marginTop: 14 }}>
            {prenotateOra.map((s, i) => (
              <li key={i}>{tr(s.giornoIso)} · {tr(String(s.ora).padStart(2, "0"))}:00</li>
            ))}
          </ul>
          <p className="nota">{t("Fino a")}{" "}{tr(FINESTRA_CANCELLAZIONE_ORE)}{t("h prima puoi ancora cancellare senza perdere l'ora: sotto quella soglia resta scalata anche se non ti presenti tu.")}</p>
          <div style={{ display: "flex", gap: 10, marginTop: 18, flexWrap: "wrap" }}>
            {(c.live ? walletOre > 0 : walletOre - oreTot > 0) && (
              <button className="b b-ghost" onClick={() => setStep("selezione")}>{t("Alloca altre ore")}</button>
            )}
            <button className="b b-blu" onClick={vaiPercorso}>{t("Vai al tuo percorso")}</button>
          </div>
        </div>
      </div>
    );
  }

  if (step === "riepilogo") {
    const saldoResiduo = walletOre - selezionati.length;
    // ordine cronologico: confronto sulla data ISO e poi sull'ora come numero
    // (non come stringa concatenata, altrimenti "12" ordinerebbe prima di "9")
    const ordinati = [...selezionati].sort((a, b) =>
      a.giornoIso !== b.giornoIso ? (a.giornoIso > b.giornoIso ? 1 : -1) : a.ora - b.ora);
    return (
      <div className="w colonna">
        <button className="indietro" onClick={() => setStep("selezione")}>{t("← Torna al calendario")}</button>
        <Settori attivo={2} etichette={[t("Slot"), t("Riepilogo"), t("Confermato")]} />
        <h1 className="paginaTitolo" style={{ marginBottom: 20 }}>{t("Riepilogo")}</h1>
        <div className="blocco">
          {ordinati.map((s, i) => (
            <div className="riga" key={i}>
              <span>{tr(s.giornoIso)} · {tr(String(s.ora).padStart(2, "0"))}{t(":00 con")}{" "}{tr(c.nome)}</span>
              <b className="mn">{tr(DURATA_SESSIONE_ORE)}{" "}{t("ora")}</b>
            </div>
          ))}
          <div className="riga"><span>{t("Ore totali")}</span><b className="mn">{tr(selezionati.length)}</b></div>
          <div className="riga">
            <span>{t("Saldo con")}{" "}{tr(c.nome)}{" "}{t("dopo la conferma")}</span>
            <b className="mn" style={{ color: "var(--bianco)" }}>{tr(saldoResiduo)}</b>
          </div>
        </div>
        <div style={{ margin: "16px 0 40px", display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="b b-blu b-lg" style={{ flex: 1, minWidth: 200 }} disabled={invio} onClick={confermaPrenotazione}>{invio ? t("Attendi…") : t("Conferma prenotazione")}</button>
          <button className="b b-ghost" onClick={() => setStep("selezione")}>{t("Modifica selezione")}</button>
        </div>
      </div>
    );
  }

  // ---- step "selezione": griglia (desktop) + agenda (mobile), stesso stato ----
  const lunedi = lunediDellaSettimana(dataRif);
  const giorniSettimana = GIORNI_SETTIMANA.map((_, i) => addGiorni(lunedi, i));
  const fusoDiverso = c.fuso && c.fuso !== fusoPilota;

  return (
    <div className="w">
      <button className="indietro" onClick={chiudi}>{t("← Torna alla scheda")}</button>
      <Settori attivo={1} etichette={[t("Slot"), t("Riepilogo"), t("Confermato")]} />
      <div className="acqTesta">
        <Identita numero={c.numero} foto={c.foto} cat={c.cat[0]} nome={c.nome} banda={anyOf(c).banda || ""} taglia="lg" />
        <h1 className="paginaTitolo">{t("Scegli gli slot con")}{" "}{tr(c.nome)}</h1>
      </div>

      <div className="blocco">
        <div className="riga">
          <span>{t("Ore da allocare")}</span>
          <b className="mn" style={{ color: "var(--bianco)" }}>{tr(selezionati.length)} / {tr(walletOre)}</b>
        </div>
        <p className="nota" style={{ marginTop: 8 }}>{t("Orari in ora locale del pilota (")}{tr(fusoPilota)}).
          {fusoDiverso && t(" {0} è su un fuso diverso ({1}): l'orario del coach è indicato tra parentesi su ogni slot libero.", c.nome, c.fuso)}
        </p>
        {motivo && <p className="nota" style={{ color: "var(--distr2)" }}>{tr(motivo)}</p>}
        {c.live && !liberi && <p className="nota" aria-busy="true">{t("Carico gli slot liberi…")}</p>}
        {c.live && liberi && liberi.size === 0 && !erroreSlot && <p className="nota">{t("{0} non ha slot liberi in questa settimana: prova la successiva.", c.nome)}</p>}
        {erroreSlot && <ErroreBox e={erroreSlot} onChiudi={() => setErroreSlot(null)} />}
      </div>

      {/* griglia — schermo largo, righe = ore, colonne = giorni */}
      <div className="calGridWrap">
        <div className="calNav">
          <button className="b b-ghost" onClick={() => setDataRif((d) => addGiorni(d, -7))} aria-label={t("Settimana precedente")}>{t("‹ Settimana")}</button>
          <span className="calNavLabel mn">{tr(fmtData(dataIso(giorniSettimana[0])))} – {tr(fmtData(dataIso(giorniSettimana[6])))}</span>
          <button className="b b-ghost" onClick={() => setDataRif((d) => addGiorni(d, 7))} aria-label={t("Settimana successiva")}>{t("Settimana ›")}</button>
        </div>
        {(() => {
          const n = giorniSettimana.reduce((a, g) => a + ORE.filter((o) => statoSlot(g, o) === "libero").length, 0);
          return <p className="calConta">{n > 0
            ? <><b>{tr(n)}</b>{" "}{n === 1 ? t("slot libero questa settimana") : t("slot liberi questa settimana")}</>
            : t("Nessuno slot libero questa settimana: prova la successiva.")}</p>;
        })()}
        <div className="calGrid">
          <div className="calGridHeadCell" />
          {giorniSettimana.map((g, i) => (
            <div className="calGridHeadCell" key={i}>
              {tr(GIORNI_SETTIMANA[i])}<b>{tr(g.getDate())}</b>
            </div>
          ))}
          {ORE.map((ora) => (
            <React.Fragment key={ora}>
              <div className="calGridOra">{tr(String(ora).padStart(2, "0"))}:00</div>
              {giorniSettimana.map((g, i) => {
                const stato = statoSlot(g, ora);
                const oraCoach = fusoDiverso ? oraLocaleCoach(ora, c.fuso, fusoPilota) : null;
                return (
                  <button key={i} className="calCell" data-stato={stato}
                          title={stato === "libero" || stato === "selezionato" ? undefined : motivoBlocco(stato, g)}
                          aria-label={`${GIORNI_SETTIMANA[i]} ${g.getDate()}, ${String(ora).padStart(2, "0")}:00 — ${stato === "libero" ? t("Libero") : stato === "selezionato" ? t("Scelto da te") : motivoBlocco(stato, g)}`}
                          aria-disabled={stato !== "libero" && stato !== "selezionato"}
                          onClick={() => clickSlot(g, ora)}>
                    {stato === "selezionato" ? `✓ ${String(ora).padStart(2, "0")}:00` : stato === "libero" ? `${String(ora).padStart(2, "0")}:00` : ""}
                    {(stato === "libero" || stato === "selezionato") && oraCoach && <small> ({tr(oraCoach)})</small>}
                  </button>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>

      <div className="legenda calLegenda">
        <span><i data-stato="libero" />{t("Libero")}</span>
        <span><i data-stato="selezionato" />{t("Scelto da te")}</span>
        <span><i data-stato="spento" />{t("Non prenotabile")}</span>
        <span><i data-stato="passato" />{t("Passato")}</span>
      </div>

      {/* agenda — mobile, un giorno alla volta, righe a piena larghezza */}
      <div className="calAgenda">
        <div className="calNav">
          <button className="b b-ghost" onClick={() => setDataRif((d) => addGiorni(d, -1))} aria-label={t("Giorno precedente")}>‹</button>
          <span className="calNavLabel mn">{tr(fmtData(dataIso(dataRif)))}</span>
          <button className="b b-ghost" onClick={() => setDataRif((d) => addGiorni(d, 1))} aria-label={t("Giorno successivo")}>›</button>
        </div>
        {(() => {
          const n = ORE.filter((o) => statoSlot(dataRif, o) === "libero" || statoSlot(dataRif, o) === "selezionato").length;
          let prossimo: Date | null = null;
          for (let k = 1; k <= 28 && !prossimo; k++) {
            const g = addGiorni(dataRif, k);
            if (ORE.some((o) => statoSlot(g, o) === "libero")) prossimo = g;
          }
          return (
            <div className="calConta">
              {n > 0 ? <><b>{tr(n)}</b>{" "}{n === 1 ? t("slot libero in questo giorno") : t("slot liberi in questo giorno")}</>
                : t("Nessuno slot libero in questo giorno.")}
              {prossimo && n === 0 && <>{" "}<button className="linkBtn" onClick={() => setDataRif(prossimo)}>{t("Vai a {0} ›", fmtData(dataIso(prossimo)))}</button></>}
            </div>
          );
        })()}
        {ORE.map((ora) => {
          const stato = statoSlot(dataRif, ora);
          if (!tutteLeOre && stato !== "libero" && stato !== "selezionato") return null;
          const oraCoach = fusoDiverso ? oraLocaleCoach(ora, c.fuso, fusoPilota) : null;
          return (
            <button key={ora} className="calAgendaRow" data-stato={stato} onClick={() => clickSlot(dataRif, ora)}>
              <span>{tr(String(ora).padStart(2, "0"))}:00{(stato === "libero" || stato === "selezionato") && oraCoach ? t(" (coach {0})", oraCoach) : ""}</span>
              <span className="ccsm">
                {stato === "selezionato" ? t("✓ selezionato") : stato === "libero" ? t("Libero · tocca per scegliere") : stato === "passato" ? t("Passato") : t("Non prenotabile")}
              </span>
            </button>
          );
        })}
        <button className="linkBtn" style={{ marginTop: 6 }} onClick={() => setTutteLeOre((v) => !v)}>
          {tutteLeOre ? t("Mostra solo le ore libere") : t("Mostra tutte le ore del giorno")}
        </button>
      </div>

      <div style={{ margin: "16px 0 40px" }}>
        <button className="b b-blu b-lg" style={{ width: "100%" }} disabled={selezionati.length === 0}
                onClick={() => setStep("riepilogo")}>
          {selezionati.length === 0 ? t("Scegli almeno uno slot") : t("Vai al riepilogo · {0} {1}", selezionati.length, selezionati.length === 1 ? t("ora") : t("ore"))}
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------- ACQUISTO ORE ----------------------------------
   Pagamento simulato in un unico step separato dalla prenotazione: si comprano le
   ore qui, poi si allocano a parte sul calendario. Nessun dato di carta reale,
   nessun backend — ma stati ed esito sono quelli veri, pronti per Stripe dopo. */
/* Ritorno dal Checkout di Stripe. Le ore non si accreditano qui: le accredita
   il server quando riceve il webhook firmato. Questa schermata chiede lo
   stato dell'acquisto finché non è definitivo (o per circa un minuto). */
function EsitoAcquisto({ esito, loggato, chiudi }) {
  const [a, setA] = useState(anyOf(null));
  const [errore, setErrore] = useState(anyOf(null));
  const [scaduto, setScaduto] = useState(false);
  useEffect(() => {
    if (!loggato) return;
    let vivo = true, n = 0, timer = 0;
    const giro = async () => {
      try {
        const r = await api("GET", `/api/pilota/acquisti/${esito.id}`);
        if (!vivo) return;
        setA(r);
        if (r.stato !== "in_attesa") return;
      } catch (e) { if (vivo) setErrore(e); return; }
      if (++n >= 30) { setScaduto(true); return; }
      timer = window.setTimeout(giro, 2000);
    };
    giro();
    return () => { vivo = false; window.clearTimeout(timer); };
  }, [esito.id, loggato]);

  let titolo, testo, colore = "var(--bianco)";
  if (!loggato) { titolo = t("Accedi per vedere il tuo acquisto"); testo = t("La sessione è scaduta mentre pagavi. Accedi: se il pagamento è riuscito trovi le ore nel tuo percorso."); }
  else if (errore) { titolo = t("Non riusciamo a leggere l'acquisto"); testo = ""; }
  else if (!a || a.stato === "in_attesa") {
    titolo = esito.esito === "annullato" ? t("Pagamento annullato?") : t("Stiamo ricevendo la conferma del pagamento…");
    testo = scaduto
      ? t("La conferma di Stripe non è ancora arrivata. Non ripetere il pagamento: appena arriva, le ore compaiono nel tuo percorso.")
      : t("Le ore vengono accreditate quando Stripe ci conferma il pagamento. Di solito bastano pochi secondi.");
  } else if (a.stato === "pagato") { titolo = t("Pagamento riuscito"); colore = "var(--verde)"; testo = t("{0} ore aggiunte al tuo portafoglio. Sono già disponibili per prenotare una sessione.", a.ore); }
  else if (a.stato === "annullato") { titolo = t("Pagamento annullato"); testo = t("Non ti è stato addebitato nulla. L'eventuale credito usato ti è stato restituito."); }
  else { titolo = t("Il pagamento non è andato a buon fine"); colore = "var(--distr2)"; testo = t("Non ti è stato addebitato nulla. Puoi riprovare dalla scheda del coach."); }

  return (
    <div className="w colonna" style={{ paddingTop: 40 }}>
      <div className="ok" aria-live="polite">
        <h2 style={{ fontSize: 24, color: colore }}>{titolo}</h2>
        {testo && <p style={{ marginTop: 10, fontSize: 14.5, lineHeight: 1.6 }}>{testo}</p>}
        {errore && <ErroreBox e={errore} />}
      </div>
      <div style={{ margin: "16px 0 40px" }}>
        <button className="b b-blu b-lg" style={{ width: "100%" }} onClick={chiudi}>{loggato ? t("Vai al tuo percorso") : t("Accedi")}</button>
      </div>
    </div>
  );
}

function AcquistoOre({ coach, offerta, walletCoach, oreDisponibiliTotali, onSuccesso, onChiudi }) {
  const [step, setStep] = useState("riepilogo"); // riepilogo | pagamento | successo
  const [esitoUltimo, setEsitoUltimo] = useState(""); // "" | "errore" | "annullato"

  // totale e costo di servizio arrivano dal server (offerte della demo: solo il prezzo)
  const totale = offerta.totale ?? offerta.prezzo, servizio = offerta.servizio ?? 0;
  // il tetto è per persona, sommato su tutti i coach — non sul singolo
  // portafoglio — quindi si verifica sul totale, anche se l'accredito finisce
  // solo nel portafoglio di questo coach
  const totaleDopoAcquisto = oreDisponibiliTotali + offerta.ore;
  const superaTetto = totaleDopoAcquisto > TETTO_ORE_MENSILI;

  const paga = () => { setStep("successo"); onSuccesso(offerta.ore, offerta.prezzo); };

  /* live: il browser manda solo l'id dell'offerta. Prezzo, credito usato e
     ore li decide il server; le ore arrivano solo dopo il webhook firmato.
     Una chiave di idempotenza per questo acquisto: un doppio clic o un
     nuovo tentativo dopo un errore di rete non creano un secondo addebito. */
  const chiaveAcquisto = useRef("");
  const [invio, setInvio] = useState(false);
  const [erroreAcq, setErroreAcq] = useState(anyOf(null));
  const vaiAlPagamento = async () => {
    if (!coach.live) return setStep("pagamento");
    if (!chiaveAcquisto.current) chiaveAcquisto.current = `acq-${offerta.id}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setInvio(true); setErroreAcq(null);
    try {
      const r = await api("POST", "/api/pilota/acquisti", { corpo: { offerta_id: offerta.id, usa_credito: true }, idempotente: chiaveAcquisto.current });
      if (r.stato === "pagato") { setStep("successo"); onSuccesso(offerta.ore, offerta.prezzo); }
      else if (r.checkout_url) window.location.assign(r.checkout_url);
      else setErroreAcq({ cosa: "Il pagamento non è ancora pronto.", azione: "Riprova tra qualche secondo." });
    } catch (e) { setErroreAcq(e); }
    finally { setInvio(false); }
  };
  const simulaErrore = () => { setEsitoUltimo("errore"); setStep("riepilogo"); };
  const annulla = () => { setEsitoUltimo("annullato"); setStep("riepilogo"); };

  if (step === "successo")
    return (
      <div className="w colonna">
        <Settori attivo={3} etichette={[t("Pacchetto"), t("Pagamento"), t("Fatto")]} />
        <div className="ok">
          <h2 style={{ fontSize: 24, color: "var(--verde)" }}>{t("Pagamento riuscito")}</h2>
          <p style={{ marginTop: 10, fontSize: 14.5, lineHeight: 1.6 }}>
            {tr(offerta.ore)}{" "}{t("ore aggiunte al tuo portafoglio con")}{" "}{tr(coach.nome)}{t(". Sono già disponibili per prenotare una sessione.")}</p>
        </div>
        <div className="stit"><span>{t("Riepilogo acquisto")}</span></div>
        <div className="blocco" style={{ marginBottom: 40 }}>
          <div className="riga"><span>{t("Pacchetto")}</span><b className="mn">{tr(offerta.ore)}{" "}{t("ore")}</b></div>
          <div className="riga"><span>{t("Pagato")}</span><b className="mn" style={{ color: "var(--bianco)" }}>{tr(eur2(totale))} €</b></div>
          {/* walletCoach qui è già il saldo aggiornato: onSuccesso ha scalato lo
              stato in App nello stesso giro di re-render che porta a "successo",
              quindi non va sommato di nuovo a offerta.ore (altrimenti si conta due volte) */}
          {!coach.live && <div className="riga"><b>{t("Ore con")}{" "}{tr(coach.nome)}{" "}{t("ora")}</b><b className="mn" style={{ color: "var(--verde)" }}>{tr(walletCoach)}</b></div>}
        </div>
        <div style={{ margin: "0 0 40px" }}>
          <button className="b b-blu b-lg" style={{ width: "100%" }} onClick={onChiudi}>{t("Torna al profilo di")}{" "}{tr(coach.nome)}
          </button>
        </div>
      </div>
    );

  if (step === "pagamento")
    return (
      <div className="w colonna">
        <button className="indietro" onClick={() => setStep("riepilogo")}>{t("← Torna al riepilogo")}</button>
        <Settori attivo={2} etichette={[t("Pacchetto"), t("Pagamento"), t("Fatto")]} />
        <h1 className="paginaTitolo" style={{ marginBottom: 20 }}>{t("Pagamento")}</h1>
        <div className="blocco">
          <p className="nota" style={{ marginTop: 0 }}>{t("Pagamento simulato: in questo prototipo non viene richiesto né salvato nessun dato di carta reale. Il bottone \"Paga\" è pronto per essere collegato a Stripe.")}</p>
          <div className="riga"><b>{t("Totale da pagare")}</b><b className="mn" style={{ color: "var(--bianco)" }}>{tr(offerta.prezzo.toFixed(2))} €</b></div>
        </div>
        <div style={{ margin: "16px 0 10px" }}>
          <button className="b b-blu b-lg" style={{ width: "100%" }} onClick={paga}>{t("Paga")}{" "}{tr(offerta.prezzo.toFixed(2))} €
          </button>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 40 }}>
          <button className="b b-ghost" onClick={simulaErrore}>{t("(demo) Simula un pagamento non riuscito")}</button>
          <button className="b b-ghost" onClick={annulla}>{t("Annulla")}</button>
        </div>
      </div>
    );

  return (
    <div className="w colonna">
      <button className="indietro" onClick={onChiudi}>{t("← Torna al profilo di")}{" "}{tr(coach.nome)}</button>
      <Settori attivo={1} etichette={[t("Pacchetto"), t("Pagamento"), t("Fatto")]} />
      <div className="acqTesta">
        <Identita numero={coach.numero} foto={coach.foto} cat={coach.cat[0]} nome={coach.nome} banda={anyOf(coach).banda || ""} taglia="lg" />
        <div><h1 className="paginaTitolo">{tr(offerta.ore)}{" "}{t("ore con")}{" "}{tr(coach.nome)}</h1></div>
      </div>

      {esitoUltimo === "errore" && (
        <div className="notaBox ambra">
          <p><b>{t("Il pagamento precedente non è andato a buon fine.")}</b>{" "}{t("Nessuna ora è stata addebitata: puoi riprovare quando vuoi.")}</p>
        </div>
      )}
      {esitoUltimo === "annullato" && (
        <div className="notaBox">
          <p>{t("Hai annullato il pagamento. Nessuna ora è stata addebitata.")}</p>
        </div>
      )}

      <div className="blocco">
        <div className="riga" style={{ color: "var(--grigio2)" }}>
          <span>{t("Ore che hai già con")}{" "}{tr(coach.nome)}</span><span className="mn">{tr(walletCoach)}</span>
        </div>
        <div className="riga"><span>{t("Pacchetto")}</span><b className="mn">{tr(offerta.ore)}{" "}{t("ore")}</b></div>
        <div className="riga"><span>{t("Ore con")}{" "}{tr(coach.nome)}</span><b className="mn">{tr(eur2(offerta.prezzo))} €</b></div>
        {servizio > 0 && (
          <div className="riga" style={{ color: "var(--grigio2)" }}>
            <span>{t("Costo di servizio CORDA")}</span>
            <span className="mn">{tr(eur2(servizio))} €</span>
          </div>
        )}
        <div className="riga"><b>{t("Paghi ora")}</b><b className="mn" style={{ color: "var(--bianco)" }}>{tr(eur2(totale))} €</b></div>
      </div>
      {servizio > 0 && <p className="liveNota">{t("Il costo di servizio copre il pagamento sicuro e la piattaforma; il coach riceve il prezzo delle sue ore. Te lo restituiamo se chiedi il recesso entro 14 giorni.")}</p>}
      {coach.live && <p className="liveNota">{t("Se hai credito CORDA viene usato per primo (e su quella parte non paghi il costo di servizio): il totale esatto lo vedi nella pagina di pagamento sicura di Stripe.")}</p>}
      {erroreAcq && <ErroreBox e={erroreAcq} onChiudi={() => setErroreAcq(null)} />}

      {superaTetto ? (
        <div className="notaBox distr">
          <p>
            <b>{t("Supereresti il tetto di")}{" "}{tr(TETTO_ORE_MENSILI)}{" "}{t("ore mensili.")}</b>{" "}{t("Il tetto conta le ore disponibili su tutti i coach insieme, non solo con")}{" "}{tr(coach.nome)}{t(": ne hai già")}{" "}
            {tr(oreDisponibiliTotali)}{" "}{t("in totale, con questo pacchetto arriveresti a")}{" "}{tr(totaleDopoAcquisto)}{t(". Scegli un pacchetto più piccolo o usa prima le ore che hai.")}</p>
        </div>
      ) : (
        <div style={{ margin: "16px 0 40px" }}>
          <button className="b b-blu b-lg" style={{ width: "100%" }} disabled={invio} onClick={vaiAlPagamento}>{invio ? t("Ti porto al pagamento…") : t("Vai al pagamento")}</button>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------- CHAT ---------------------------------- */

function Chat({ coachId, chiudi, note, setNote, messaggi: tuttiMessaggi, setMessaggi, notificheEmail, setNotificheEmail }) {
  const co = COACHES.find((c) => c.id === coachId);
  const messaggi = tuttiMessaggi[coachId] || [];
  const [bozza, setBozza] = useState("");
  const [citaAperto, setCitaAperto] = useState(false);
  const [salvate, setSalvate] = useState(messaggi.map((m) => m.id).slice(0, 0));

  const noteCoach = note.filter((n) => n.coachId === coachId);

  const invia = () => {
    const testo = bozza.trim();
    if (!testo) return;
    setMessaggi(coachId, (prev) => [...prev, { id: `local-${prev.length}-${Date.now()}`, da: "pilota", testo, quando: new Date().toISOString(), letto: true }]);
    setBozza("");
  };

  // origine "chat": resta distinta dai consigli scritti dal coach in sessione
  // (punto 4) — non si mescolano nella lista note
  const salvaComeNota = (m) => {
    setNote((prev) => [
      { id: `n-${Date.now()}`, coachId, data: new Date().toISOString().slice(0, 10), pista: null, testo: m.testo, fatto: false, origine: "chat" },
      ...prev,
    ]);
    setSalvate((prev) => [...prev, m.id]);
  };

  const citaNota = (n) => {
    setBozza((prev) => (prev ? prev + "\n" : "") + t("↳ Nota del {0}: \"{1}\"", fmtData(n.data), n.testo));
    setCitaAperto(false);
  };

  return (
    <div className="w">
      <button className="indietro" onClick={chiudi}>{t("← Torna indietro")}</button>

      <div className="cctop" style={{ marginTop: 8 }}>
        <Identita numero={co?.numero} foto={co?.foto} cat={co?.cat?.[0]} nome={co?.nome || ""} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="ccnome">{co?.nome || t("Coach")}</div>
          <div className="ccsub">{t("Chat privata · resta dentro CORDA")}</div>
        </div>
      </div>

      <div className="chatBox">
        {messaggi.length === 0 && (
          <p className="nota" style={{ marginTop: 0 }}>{t("Nessun messaggio ancora. Scrivi per iniziare la conversazione.")}</p>
        )}
        {messaggi.map((m) => (
          <div className={`msg ${m.da === "pilota" ? "mio" : "loro"}`} key={m.id}>
            <p>{tr(m.testo)}</p>
            <span className="msgOra">
              {tr(new Date(m.quando).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }))}
              {m.da === "coach" && !salvate.includes(m.id) && (
                <button className="msgAzione" onClick={() => salvaComeNota(m)}>{t("Salva come nota")}</button>
              )}
              {m.da === "coach" && salvate.includes(m.id) && <span className="msgAzione fatta">{t("Salvato tra le note")}</span>}
            </span>
          </div>
        ))}
      </div>

      {noteCoach.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <button className="apri" onClick={() => setCitaAperto((v) => !v)}>
            {citaAperto ? t("▾ Chiudi") : t("▸ Cita una nota")}
          </button>
          {citaAperto && (
            <div className="blocco" style={{ marginTop: 6 }}>
              {noteCoach.map((n) => (
                <button className="citarow" key={n.id} onClick={() => citaNota(n)}>
                  <span>{tr(n.testo)}</span><span className="nn">{tr(fmtData(n.data))}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="chatInput">
        <input type="text" value={bozza} onChange={(e) => setBozza(e.target.value)}
               placeholder={t("Scrivi un messaggio…")} onKeyDown={(e) => e.key === "Enter" && invia()} />
        <button className="b b-blu" onClick={invia}>{t("Invia")}</button>
      </div>
      <p className="nota">{t("I messaggi restano dentro CORDA e seguono le stesse regole di privacy e conservazione del resto dei tuoi dati.")}</p>

      <label className="prefEmail">
        <input type="checkbox" checked={notificheEmail} onChange={(e) => setNotificheEmail(e.target.checked)} />{t("Ricevi un'email quando arriva un nuovo messaggio e non sei online. Puoi disattivarlo quando vuoi.")}</label>
    </div>
  );
}

/* ------------------------------ STANZA SESSIONE ------------------------------
   Il bottone "Avvia sessione" apre questa pagina: la cornice CORDA attorno a una
   videochiamata. Il fornitore WebRTC (LiveKit / Daily / Whereby — [DA CONFERMARE])
   non è ancora scelto, quindi qui c'è solo il placeholder + il legame con la
   prenotazione. Quello che conta davvero, e che costruiamo già ora, è cosa
   succede a fine sessione: è lì che la sessione lascia traccia in CORDA anche se
   il coach preferisce condurla altrove.
   Niente registrazione: fuori scope per questo giro (consenso di entrambe le
   parti, storage, obblighi GDPR aggiuntivi — si valuta a parte). */
/* Piattaforma di un link di sessione (stesso elenco che accetta il server). */
function piattaformaDi(link) {
  try {
    const u = new URL(String(link || ""));
    if (u.protocol !== "https:") return null;
    const h = u.hostname.toLowerCase();
    if (["discord.gg", "discord.com", "www.discord.com", "discordapp.com", "www.discordapp.com"].includes(h)) return "Discord";
    if (h === "zoom.us" || h.endsWith(".zoom.us")) return "Zoom";
    if (h === "meet.google.com") return "Google Meet";
  } catch { /* non è un indirizzo */ }
  return null;
}

/* Stanza della sessione, versione collegata al server. La videochiamata si fa
   sulla piattaforma indicata dal coach; qui si apre il link e, a fine
   sessione, il pilota la conferma davvero (è la conferma che fa maturare il
   compenso del coach). Niente "sessione registrata" finta. */
function StanzaSessioneLive({ prenotazione, coach, chiudi, lato, allievoNome, onConferma, vaiScheda }) {
  const daCoach = lato === "coach";
  const [chiedi, setChiedi] = useState(false);
  const [invio, setInvio] = useState(false);
  const [errore, setErrore] = useState(anyOf(null));
  const [fatto, setFatto] = useState(false);
  const [, setTick] = useState(0);
  useEffect(() => { const x = setInterval(() => setTick((n) => n + 1), 30000); return () => clearInterval(x); }, []);
  const link = prenotazione.coachLink ?? prenotazione.link ?? null;
  const piatt = piattaformaDi(link);
  const fine = new Date(prenotazione.fineIso || new Date(new Date(prenotazione.inizioIso).getTime() + 3600000).toISOString());
  const finita = Date.now() >= fine.getTime();
  const oraFine = `${String(fine.getHours()).padStart(2, "0")}:${String(fine.getMinutes()).padStart(2, "0")}`;
  const dataOrario = prenotazione.orario.includes("·") ? prenotazione.orario : `${fmtData(prenotazione.data)} · ${prenotazione.orario}`;
  const altro = daCoach ? (prenotazione.allievoNome || allievoNome) : coach?.nome;

  const conferma = async () => {
    setInvio(true); setErrore(null);
    try { await onConferma(prenotazione.id); setFatto(true); }
    catch (e) { setErrore(e); }
    finally { setInvio(false); setChiedi(false); }
  };

  if (fatto)
    return (
      <div className="w colonna">
        <div className="ok" style={{ marginTop: 26 }}>
          <h2 style={{ fontSize: 22, color: "var(--verde)" }}>{t("Sessione confermata")}</h2>
          <p style={{ marginTop: 10, fontSize: 14.5, lineHeight: 1.6 }}>{t("L'ora è stata scalata dal tuo portafoglio e il compenso del coach è maturato.")}</p>
        </div>
        <div style={{ margin: "20px 0 40px", display: "flex", gap: 10, flexWrap: "wrap" }}>
          {vaiScheda && <button className="b b-blu" onClick={() => { chiudi(); vaiScheda(coach); }}>{t("Prenota la prossima sessione")}</button>}
          <button className="b b-ghost" onClick={chiudi}>{t("Torna al percorso")}</button>
        </div>
      </div>
    );

  return (
    <div className="w colonna">
      <button className="indietro" onClick={chiudi}>{daCoach ? t("← Torna all'area coach") : t("← Torna al percorso")}</button>
      <div className="paginaTesta">
        <h1 className="paginaTitolo" style={{ fontSize: 26 }}>{t("Sessione con")}{" "}{altro}</h1>
        <span className="paginaConta">{tr(dataOrario)} – {oraFine}</span>
      </div>

      <div className="blocco">
        {piatt ? (
          <>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6 }}>
              {daCoach ? t("Le tue sessioni si svolgono su {0}.", piatt) : t("{0} fa le sessioni su {1}.", coach?.nome || t("Il coach"), piatt)}
            </p>
            <a className="b b-blu b-lg" style={{ display: "block", textAlign: "center", marginTop: 14, textDecoration: "none" }}
               href={link} target="_blank" rel="noopener noreferrer">{t("Apri {0}", piatt)}</a>
            <p className="nota">{t("Si apre in una nuova scheda o nell'app. Quando avete finito, torna qui.")}</p>
          </>
        ) : daCoach ? (
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6 }}>
            <b>{t("Non hai ancora indicato dove fai le sessioni.")}</b>{" "}{t("Aggiungi il link di Discord, Zoom o Google Meet in Profilo: il pilota lo troverà qui.")}</p>
        ) : (
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6 }}>
            <b>{t("Il coach non ha ancora indicato dove si fa la sessione.")}</b>{" "}{t("Scrivigli in chat dal tuo percorso per avere il link.")}</p>
        )}
      </div>

      {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}

      {daCoach ? (
        <p className="nota">{t("A fine sessione la conferma il pilota; se non lo fa, si conferma da sola dopo qualche giorno. Alla conferma il compenso matura.")}</p>
      ) : !finita ? (
        <div className="notaBox" style={{ marginTop: 14 }}>
          <p>{t("La sessione finisce alle {0}: da quel momento potrai confermare che si è svolta.", oraFine)}</p>
        </div>
      ) : chiedi ? (
        <div className="notaBox ambra" style={{ marginTop: 14 }}>
          <p><b>{t("Confermi che la sessione si è svolta?")}</b>{" "}{t("L'ora viene scalata dal tuo portafoglio e il coach riceve il compenso. Dopo la conferma non si può più segnalare un problema.")}</p>
          <div style={{ display: "flex", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
            <button className="b b-blu" disabled={invio} onClick={conferma}>{invio ? t("Invio…") : t("Sì, confermo")}</button>
            <button className="b b-ghost" disabled={invio} onClick={() => setChiedi(false)}>{t("Annulla")}</button>
          </div>
        </div>
      ) : (
        <div style={{ margin: "20px 0 0" }}>
          <button className="b b-rosso b-lg" style={{ width: "100%" }} onClick={() => setChiedi(true)}>{t("Conferma che si è svolta")}</button>
          <p className="nota">{t("Se c'è stato un problema, torna al percorso e usa «Il coach non si è presentato?».")}</p>
        </div>
      )}
      <div style={{ height: 40 }} />
    </div>
  );
}

function StanzaSessione({ prenotazione, coach, chiudi, onTermina, vaiScheda = null, lato = "pilota", allievoNome = "", onConferma = anyOf(null) }) {
  if (prenotazione.live)
    return <StanzaSessioneLive prenotazione={prenotazione} coach={coach} chiudi={chiudi} lato={lato}
                               allievoNome={allievoNome} onConferma={onConferma} vaiScheda={vaiScheda} />;
  const daCoach = lato === "coach";
  const [terminata, setTerminata] = useState(false);
  const [confermaTermina, setConfermaTermina] = useState(false);
  const apriScheda = anyOf(vaiScheda);
  const dataOrario = prenotazione.orario.includes("·")
    ? prenotazione.orario
    : `${fmtData(prenotazione.data)} · ${prenotazione.orario}`;

  const termina = () => {
    onTermina();
    setTerminata(true);
  };

  if (terminata)
    return (
      <div className="w">
        <div className="ok" style={{ marginTop: 26 }}>
          <h2 style={{ fontSize: 22, color: "var(--verde)" }}>{t("Sessione registrata")}</h2>
          <p style={{ marginTop: 10, fontSize: 14.5, lineHeight: 1.6 }}>{t("Anche se la videochiamata è avvenuta altrove, partendo da qui la sessione resta tracciata in CORDA.")}</p>
        </div>
        <div className="blocco">
          <div className="riga"><span>{t("Conteggio sessioni")}</span><b className="mn" style={{ color: "var(--verde)" }}>{t("aggiornato")}</b></div>
          <div className="riga"><span>{t("Richiesta di nota")}</span><b className="mn" style={{ color: "var(--verde)" }}>{daCoach ? t("da scrivere") : t("inviata a {0}", coach?.nome)}</b></div>
          <div className="riga"><span>{t("Richiesta di recensione")}</span><b className="mn" style={{ color: "var(--verde)" }}>{t("avviata")}</b></div>
        </div>
        <div style={{ margin: "20px 0 40px", display: "flex", gap: 10, flexWrap: "wrap" }}>
          {!daCoach && (
            <button className="b b-blu" onClick={() => { chiudi(); if (apriScheda) apriScheda(coach); }}>{t("Prenota la prossima sessione")}</button>
          )}
          <button className="b b-ghost" onClick={chiudi}>{daCoach ? t("Torna all'area coach") : t("Torna al percorso")}</button>
        </div>
      </div>
    );

  return (
    <div className="w">
      <button className="indietro" onClick={chiudi}>{daCoach ? t("← Torna all'area coach") : t("← Torna al percorso")}</button>
      <div className="stanzaTesta">
        <Identita numero={coach?.numero} foto={coach?.foto} cat={coach?.cat?.[0]} nome={coach?.nome || ""} />
        <Identita numero={PILOTA_DEMO.numero} nome={daCoach ? allievoNome : PILOTA_DEMO.nome} />
        <h1 className="paginaTitolo" style={{ fontSize: 26 }}>{t("Sessione con")}{" "}{daCoach ? allievoNome : coach?.nome}</h1>
        <span className="stanzaLive mn">{t("In pista ·")}{" "}{tr(dataOrario)}</span>
      </div>

      <div className="stanzaVideo">
        <div>
          <div className="eyebrow">{t("Stanza video · fornitore da confermare")}</div>
          <p style={{ marginTop: 10, color: "var(--grigio)", fontSize: 14.5, lineHeight: 1.6, maxWidth: "40ch", margin: "10px auto 0" }}>{t("Qui comparirà la stanza video/voce/condivisione schermo, incorporata da un fornitore WebRTC specializzato (LiveKit, Daily o Whereby — scelta ancora da confermare).")}</p>
        </div>
      </div>

      <div className="blocco" style={{ marginTop: 16 }}>
        <div className="riga"><span>{t("Coach")}</span><span>{tr(coach?.nome)}</span></div>
        <div className="riga"><span>{t("Sessione")}</span><span>{tr(dataOrario)}</span></div>
        <div className="riga"><span>{t("Pilota")}</span><span>{daCoach ? allievoNome : PILOTA_DEMO.nome}</span></div>
      </div>

      <p className="nota">{t("Il coach può comunque condurre la sessione dal suo Discord se preferisce: partendo da qui, resta comunque tracciata in CORDA.")}</p>

      {confermaTermina && (
        <div className="notaBox distr" style={{ marginTop: 14 }}>
          <p>
            <b>{t("Terminare la sessione?")}</b>{" "}{t("Partiranno il conteggio sessioni, la richiesta di nota al coach e la richiesta di recensione.")}</p>
          <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
            <button className="b b-distr" onClick={termina}>{t("Conferma")}</button>
            <button className="b b-ghost" onClick={() => setConfermaTermina(false)}>{t("Annulla")}</button>
          </div>
        </div>
      )}

      <div style={{ margin: "20px 0 40px" }}>
        <button className="b b-rosso b-lg" style={{ width: "100%" }} onClick={() => setConfermaTermina(true)}>{t("Termina sessione")}</button>
      </div>
    </div>
  );
}

/* ---------------------------- Scheda Pilota --------------------------------
   Chi sei, non come stai andando: statica, è quello che il coach vede quando
   siete abbinati (a differenza de "Il mio percorso", che è dinamica ed è solo
   per il pilota). Due strati come "Il mio percorso": obiettivi/logistica/
   postazione/nota sono dati CORDA, disponibili subito; identità verificata,
   iRating, licenza e Safety Rating arrivano dall'account iRacing collegato.
   Lo stato qui dentro è locale al componente, come i filtri di Cerca: si
   azzera se lasci la scheda e ci torni — stessa scelta già fatta altrove. */

// sintesi di sola lettura: quello che vede il coach quando siete abbinati —
// email e dati di fatturazione non compaiono qui perché non fanno parte del
// profilo che il coach vede, restano un dato di account privato
/* ---------------------------- I miei risultati ----------------------------
   Le ultime gare ufficiali del pilota, lette dal suo account iRacing.
   DEMO: i risultati qui sotto sono di esempio. Serie, settimane e piste
   vengono dal calendario reale (src/calendari.ts), quindi circuito e data
   tornano sempre. Con l'integrazione vera arriveranno dall'API dati di iRacing
   (ultime gare del membro + dettaglio di ogni sessione), con gli stessi campi.
   q = posizione in qualifica, arr = posizione d'arrivo (0 = ritirato),
   iscritti = piloti nello split, ir = variazione di iRating, inc = incidenti. */
const RISULTATI_DEMO = [
  { serie: "GT Sprint Series by Simucube", sett: 12, giorno: "2026-12-05", ora: "20:00", q: 6, arr: 4, iscritti: 22, sof: 2210, pista: "Asciutta", temp: 18, cielo: "Sereno", ir: 41, inc: 2 },
  { serie: "GT3 Challenge Fixed by Fanatec", sett: 12, giorno: "2026-12-02", ora: "21:30", q: 4, arr: 2, iscritti: 18, sof: 1980, pista: "Asciutta", temp: 21, cielo: "Poco nuvoloso", ir: 47, inc: 1 },
  { serie: "GT Sprint Series by Simucube", sett: 11, giorno: "2026-11-28", ora: "18:00", q: 9, arr: 11, iscritti: 24, sof: 2105, pista: "Asciutta", temp: 27, cielo: "Sereno", ir: -22, inc: 6 },
  { serie: "GT3 Challenge Fixed by Fanatec", sett: 11, giorno: "2026-11-25", ora: "21:30", q: 7, arr: 8, iscritti: 20, sof: 2040, pista: "Asciutta", temp: 16, cielo: "Nuvoloso", ir: -6, inc: 4 },
  { serie: "GT Sprint Series by Simucube", sett: 10, giorno: "2026-11-21", ora: "20:00", q: 5, arr: 3, iscritti: 20, sof: 2280, pista: "Bagnata", temp: 15, cielo: "Pioggia leggera", ir: 58, inc: 0 },
  { serie: "GT3 Challenge Fixed by Fanatec", sett: 10, giorno: "2026-11-18", ora: "21:30", q: 3, arr: 5, iscritti: 17, sof: 1890, pista: "Asciutta", temp: 19, cielo: "Sereno", ir: -3, inc: 2 },
  { serie: "GT Sprint Series by Simucube", sett: 9, giorno: "2026-11-14", ora: "18:00", q: 8, arr: 7, iscritti: 23, sof: 2060, pista: "Asciutta", temp: 19, cielo: "Poco nuvoloso", ir: 12, inc: 4 },
  { serie: "GT3 Challenge Fixed by Fanatec", sett: 9, giorno: "2026-11-11", ora: "21:30", q: 10, arr: 6, iscritti: 21, sof: 2015, pista: "Asciutta", temp: 22, cielo: "Sereno", ir: 29, inc: 3 },
  { serie: "GT Sprint Series by Simucube", sett: 8, giorno: "2026-11-07", ora: "20:00", q: 12, arr: 9, iscritti: 25, sof: 2190, pista: "In asciugatura", temp: 13, cielo: "Nuvoloso", ir: 19, inc: 3 },
  { serie: "GT3 Challenge Fixed by Fanatec", sett: 8, giorno: "2026-11-04", ora: "21:30", q: 6, arr: 0, iscritti: 19, sof: 1960, pista: "Asciutta", temp: 17, cielo: "Poco nuvoloso", ir: -71, inc: 12 },
].map((g, i) => {
  const sr = stagioneDi("26s4").serie.find((x) => x.nome === g.serie);
  const w = sr?.sett.find(([n]) => n === g.sett);
  return { ...g, id: `g${i + 1}`, serieId: sr?.id || "", circuito: w ? w[2] : "—", auto: t("Ferrari 296 GT3") };
});

const posTesto = (p) => (p > 0 ? `P${p}` : t("Rit."));

// il colore che rappresenta il pilota nei grafici: quello della sua banda.
// Con la foto la banda non si vede, quindi si torna al viola CORDA; senza
// una scelta vale la banda di default (blu, ruote coperte).
const coloreLinea = ({ foto, banda }) => (foto ? "#B08BFF" : banda || "#3B7BF0");

/* Andamento dell'iRating sulle ultime gare: un punto prima della prima gara e
   uno dopo ciascuna. Una sola serie, quindi niente legenda: la nomina il
   titolo. Al passaggio (o al tocco) un mirino con il dettaglio della gara. */
function GraficoIRating({ gare, irFinale, colore }) {
  const [attivo, setAttivo] = useState(-1);
  const cron = [...gare].reverse(); // dalla più vecchia
  const base = irFinale - cron.reduce((t, g) => t + g.ir, 0);
  const punti = [{ ir: base, g: anyOf(null) }];
  cron.forEach((g) => punti.push({ ir: punti[punti.length - 1].ir + g.ir, g }));
  const valori = punti.map((p) => p.ir);
  const passo = 50;
  const min = Math.floor((Math.min(...valori) - 20) / passo) * passo;
  const max = Math.ceil((Math.max(...valori) + 20) / passo) * passo;
  const W = 1000, H = 260;
  const x = (i) => (i / (punti.length - 1)) * W;
  const y = (v) => H - ((v - min) / (max - min)) * H;
  const linea = punti.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.ir).toFixed(1)}`).join(" ");
  const area = `${linea} L${W},${H} L0,${H} Z`;
  const griglia = anyOf([]);
  for (let v = min; v <= max; v += passo) griglia.push(v);
  const etichette = griglia.length > 5 ? griglia.filter((_, i) => i % 2 === 0) : griglia;
  const pct = (i) => `${(x(i) / W) * 100}%`;
  const pctY = (v) => `${(y(v) / H) * 100}%`;
  const sel = attivo >= 0 ? punti[attivo] : null;
  const delta = irFinale - base;

  return (
    <figure className="grafico" style={anyOf({ "--serie": colore })}>
      <figcaption className="graficoTesta">
        <span><b>{t("Andamento iRating")}</b><span className="aiuto">{t("Road · ultime")}{" "}{tr(gare.length)}{" "}{t("gare")}</span></span>
        <span className="graficoValore">
          <b className="mn">{tr(irFinale.toLocaleString(locale()))}</b>
          <span className="mn" style={{ color: delta >= 0 ? "var(--verde)" : "var(--distr2)" }}>{delta >= 0 ? "+" : "−"}{tr(Math.abs(delta))}</span>
        </span>
      </figcaption>
      <div className="graficoArea">
        <div className="graficoY" aria-hidden="true">
          {etichette.map((v) => <span key={v} className="mn" style={{ top: pctY(v) }}>{tr(v.toLocaleString(locale()))}</span>)}
        </div>
        <div className="graficoPiano" onMouseLeave={() => setAttivo(-1)}>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
            {griglia.map((v) => <line key={v} x1="0" x2={W} y1={y(v)} y2={y(v)} className="graficoRiga" vectorEffect="non-scaling-stroke" />)}
            <path d={area} className="graficoFondo" />
            <path d={linea} className="graficoLinea" vectorEffect="non-scaling-stroke" />
            {sel && <line x1={x(attivo)} x2={x(attivo)} y1="0" y2={H} className="graficoMirino" vectorEffect="non-scaling-stroke" />}
          </svg>
          {punti.map((p, i) => (
            <span key={i} className="graficoPunto" data-on={i === attivo || (attivo < 0 && i === punti.length - 1) ? "1" : "0"}
                  style={{ left: pct(i), top: pctY(p.ir) }} />
          ))}
          {punti.map((p, i) => (
            <button key={i} className="graficoBersaglio" style={{ left: pct(i), width: `${100 / (punti.length - 1)}%` }}
                    onMouseEnter={() => setAttivo(i)} onFocus={() => setAttivo(i)} onBlur={() => setAttivo(-1)}
                    onClick={() => setAttivo(i === attivo ? -1 : i)}
                    aria-label={p.g ? t("{0}, {1}: {2} iRating ({3}{4})", giornoBreve(p.g.giorno), p.g.circuito, p.ir, p.g.ir >= 0 ? "+" : "", p.g.ir) : t("Prima di queste gare: {0} iRating", p.ir)} />
          ))}
          {sel && (
            <div className="graficoTip" data-lato={attivo > punti.length / 2 ? "sx" : "dx"} style={{ left: pct(attivo), top: pctY(sel.ir) }}>
              <b className="mn">{tr(sel.ir.toLocaleString(locale()))}{" "}{t("iR")}</b>
              {sel.g ? (
                <>
                  <span>{tr(giornoBreve(sel.g.giorno))} · {tr(sel.g.circuito)}</span>
                  <span>{tr(posTesto(sel.g.arr))}{" "}{t("su")}{" "}{tr(sel.g.iscritti)} · <span className="mn" style={{ color: sel.g.ir >= 0 ? "var(--verde)" : "var(--distr2)" }}>{sel.g.ir >= 0 ? "+" : "−"}{tr(Math.abs(sel.g.ir))}</span></span>
                </>
              ) : <span>{t("Prima di queste gare")}</span>}
            </div>
          )}
        </div>
      </div>
      <div className="graficoX aiuto" aria-hidden="true">
        <span>{tr(giornoBreve(cron[0].giorno))}</span>
        <span>{tr(giornoBreve(cron[cron.length - 1].giorno))}</span>
      </div>
    </figure>
  );
}
const giornoBreve = (iso) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" });

function Risultati({ iracingCollegato, setIracingCollegato, colore = "#B08BFF" }) {
  const [filtro, setFiltro] = useState("");
  if (!iracingCollegato)
    return (
      <div className="w colonna">
        <div className="paginaTesta"><h1 className="paginaTitolo">{t("I miei risultati")}</h1></div>
        <div className="lockbox" style={{ marginTop: 20 }}>
          <div className="eyebrow">{t("Da collegare")}</div>
          <p style={{ marginTop: 10, color: "var(--grigio)", fontSize: 14.5, lineHeight: 1.6 }}>{t("Collega il tuo account iRacing e qui trovi le tue ultime gare ufficiali: qualifica e arrivo, circuito, auto, SOF e condizioni della pista. Si aggiornano da sole dopo ogni gara.")}</p>
          <button className="b b-blu" style={{ marginTop: 14 }} onClick={() => setIracingCollegato?.(true)}>{t("Collega il tuo account iRacing")}</button>
        </div>
      </div>
    );

  const serieUsate = [...new Set(RISULTATI_DEMO.map((g) => g.serie))];
  const gare = RISULTATI_DEMO.filter((g) => !filtro || g.serie === filtro);
  const finite = gare.filter((g) => g.arr > 0);
  const media = finite.length ? finite.reduce((t, g) => t + g.arr, 0) / finite.length : 0;
  const migliore = finite.length ? Math.min(...finite.map((g) => g.arr)) : 0;
  const irTot = gare.reduce((t, g) => t + g.ir, 0);

  return (
    <div className="w risultati">
      <div className="paginaTesta">
        <h1 className="paginaTitolo">{t("I miei risultati")}</h1>
        <span className="paginaConta">{t("Gare ufficiali · da iRacing")}</span>
      </div>

      <div className="schedaKpi">
        <div><b className="mn">{tr(gare.length)}</b><span>{t("gare")}</span></div>
        <div><b className="mn">{media ? `P${media.toFixed(1).replace(".", ",")}` : "—"}</b><span>{t("arrivo medio")}</span></div>
        <div><b className="mn">{migliore ? `P${migliore}` : "—"}</b><span>{t("miglior arrivo")}</span></div>
        <div>
          <b className="mn" style={{ color: irTot >= 0 ? "var(--verde)" : "var(--distr2)" }}>{irTot >= 0 ? "+" : "−"}{tr(Math.abs(irTot))}</b>
          <span>{t("iRating in queste gare")}</span>
        </div>
      </div>

      <GraficoIRating gare={RISULTATI_DEMO} irFinale={PILOTA_DEMO.ir} colore={colore} />

      <div className="subnav" role="group" aria-label={t("Filtra per serie")}>
        <button data-on={filtro === "" ? "1" : "0"} onClick={() => setFiltro("")}>{t("Tutte le serie")}</button>
        {serieUsate.map((x) => (
          <button key={x} data-on={filtro === x ? "1" : "0"} onClick={() => setFiltro(x)}>{tr(x)}</button>
        ))}
      </div>

      <div className="gare" role="table" aria-label={t("Ultime gare")}>
        <div className="garaRiga garaTesta" role="row">
          <span role="columnheader">{t("Data")}</span>
          <span role="columnheader">{t("Circuito e serie")}</span>
          <span role="columnheader">{t("Qualifica → Gara")}</span>
          <span role="columnheader">{t("SOF")}</span>
          <span role="columnheader">{t("Pista")}</span>
          <span role="columnheader" className="dx">{t("iRating")}</span>
        </div>
        {gare.map((g) => {
          const guadagno = g.arr > 0 ? g.q - g.arr : 0;
          return (
            <div className="garaRiga" role="row" key={g.id} data-podio={g.arr > 0 && g.arr <= 3 ? "1" : "0"}>
              <span role="cell" className="garaData">
                <b>{tr(giornoBreve(g.giorno))}</b><span className="aiuto">{tr(g.ora)}{" "}{t("· sett.")}{" "}{tr(g.sett)}</span>
              </span>
              <span role="cell" className="garaLuogo">
                <b>{tr(g.circuito)}</b>
                <span className="aiuto">{tr(g.serie)} · {tr(g.auto)}</span>
              </span>
              <span role="cell" className="garaPos">
                <span className="mn garaQ" aria-label={t("Qualifica {0}", posTesto(g.q))}>{tr(posTesto(g.q))}</span>
                <span className="garaFreccia" aria-hidden="true">→</span>
                <b className="mn garaArr" aria-label={t("Arrivo {0} su {1}", posTesto(g.arr), g.iscritti)}>{tr(posTesto(g.arr))}</b>
                <span className="aiuto">{t("su")}{" "}{tr(g.iscritti)}</span>
                {guadagno !== 0 && (
                  <span className="garaDelta mn" data-su={guadagno > 0 ? "1" : "0"}>
                    {guadagno > 0 ? `+${guadagno}` : guadagno}{" "}{t("pos.")}</span>
                )}
              </span>
              <span role="cell" className="garaSof"><span className="etichettaMobile">{t("SOF")}{" "}</span><b className="mn">{tr(g.sof.toLocaleString(locale()))}</b></span>
              <span role="cell" className="garaMeteo" data-pista={g.pista === "Asciutta" ? "asciutta" : "bagnata"}>
                <b>{tr(g.pista)}</b><span className="aiuto">{tr(g.temp)} °C · {tr(g.cielo)}</span>
              </span>
              <span role="cell" className="garaIr dx">
                <b className="mn" style={{ color: g.ir >= 0 ? "var(--verde)" : "var(--distr2)" }}>{g.ir >= 0 ? "+" : "−"}{tr(Math.abs(g.ir))}</b>
                <span className="aiuto">{tr(g.inc)}{t("x inc.")}</span>
              </span>
            </div>
          );
        })}
      </div>
      <p className="nota" style={{ marginBottom: 40 }}>{t("Solo gare ufficiali, dalla più recente. Le posizioni sono quelle della tua classe.")}</p>
    </div>
  );
}


/* Scelta di una periferica in due passi: marca, poi modello. Il tipo (direct
   drive, cella di carico...) si ricava dal modello e si mostra sotto, così il
   pilota non deve saperlo da sé. valore = { marca, modello }. */
function SceltaPeriferica({ id, etichetta, catalogo, valore, setValore }) {
  const marca = catalogo.find((x) => x.marca === valore.marca);
  const tipo = tipoDi(catalogo, valore.marca, valore.modello);
  return (
    <div className="campo">
      <label htmlFor={id}>{tr(etichetta)}</label>
      <div className="duoSelect">
        <select id={id} value={valore.marca} onChange={(e) => setValore({ marca: e.target.value, modello: "" })}>
          <option value="">{t("Marca")}</option>
          {catalogo.map((x) => <option value={x.marca} key={x.marca}>{tr(x.marca)}</option>)}
          <option value={ALTRO}>{tr(ALTRO)}</option>
        </select>
        {marca && (
          <select aria-label={t("{0}: modello", etichetta)} value={valore.modello}
                  onChange={(e) => setValore({ ...valore, modello: e.target.value })}>
            <option value="">{t("Modello")}</option>
            {marca.modelli.map((x) => <option value={x.m} key={x.m}>{tr(x.m)}</option>)}
            <option value={ALTRO}>{tr(ALTRO)}</option>
          </select>
        )}
      </div>
      {tipo && <p className="aiuto">{t("Tipo:")}{" "}{tr(tipo)}</p>}
    </div>
  );
}

const testoPeriferica = (catalogo, v) => {
  if (!v.marca) return "";
  const tipo = tipoDi(catalogo, v.marca, v.modello);
  return [v.marca, v.modello].filter(Boolean).map(tr).join(" ") + (tipo ? ` (${tr(tipo)})` : "");
};

function AnteprimaScheda({
  iracingCollegato, vetture, serieCorse, obiettivi, irTarget, fasceOrarie, lingua, fuso, base, pedali, postazione, notaCoach,
  numero = "", foto = null, banda = "",
}) {
  const postazioneTesto = [testoPeriferica(BASI, base), testoPeriferica(PEDALIERE, pedali), postazione].filter(Boolean);
  return (
    <div className="blocco">
      <div className="acqTesta" style={{ marginBottom: 0 }}>
        <Identita numero={numero || PILOTA_DEMO.numero} foto={foto} nome={PILOTA_DEMO.nome} taglia="lg" banda={banda} />
        <div><b style={{ fontSize: 18 }}>{tr(PILOTA_DEMO.nome)}</b><div className="nota" style={{ marginTop: 2 }}>{t("Quello che vede il coach quando siete abbinati")}</div></div>
      </div>

      <div className="stit" style={{ marginTop: 18 }}><span>{t("Identità verificata")}</span></div>
      {iracingCollegato ? (
        <div className="riga"><span>{t("iRating")}</span><b className="mn" style={{ color: "var(--verde)" }}>{tr(PILOTA_DEMO.ir)}{" "}{t("· verificato")}</b></div>
      ) : <p className="nn">{t("Non ancora collegato — il coach non vede un iRating verificato.")}</p>}

      <div className="stit" style={{ marginTop: 18 }}><span>{t("Cosa guido")}</span></div>
      <div className="chips">
        {vetture.length > 0
          ? vetture.map((v) => <span className="chip" key={v}>{tr(v)}</span>)
          : <span className="nn">{t("Nessuna vettura indicata")}</span>}
      </div>
      {serieCorse.length > 0 && (
        <p className="nn" style={{ marginTop: 8 }}>{t("Corre in:")}{" "}{serieCorse.map((id) => serieDaId(id)?.nome).filter(Boolean).join(" · ")}
        </p>
      )}

      <div className="stit" style={{ marginTop: 18 }}><span>{t("Obiettivi")}</span></div>
      <div className="chips">
        {obiettivi.length > 0
          ? obiettivi.map((k) => <span className="chip" key={k}>{tr(OBIETTIVI.find((o) => o.k === k)?.l)}</span>)
          : <span className="nn">{t("Nessun obiettivo indicato")}</span>}
        {irTarget && <span className="chip">{t("Target: +")}{tr(irTarget)}{" "}{t("iR")}</span>}
      </div>

      <div className="stit" style={{ marginTop: 18 }}><span>{t("Logistica")}</span></div>
      <div className="chips">
        {fasceOrarie.length > 0
          ? fasceOrarie.map((f) => <span className="chip" key={f}>{tr(f)}</span>)
          : <span className="nn">{t("Nessuna fascia indicata")}</span>}
      </div>
      <p className="nn" style={{ marginTop: 8 }}>
        {tr(LINGUE.find((l) => l.k === lingua)?.l)} · {tr(fuso)}
      </p>

      {postazioneTesto.length > 0 && (
        <>
          <div className="stit" style={{ marginTop: 18 }}><span>{t("Postazione")}</span></div>
          <p className="nn">{postazioneTesto.map(tr).join(" · ")}</p>
        </>
      )}

      {notaCoach && (
        <>
          <div className="stit" style={{ marginTop: 18 }}><span>{t("Nota per il coach")}</span></div>
          <p className="nota" style={{ marginTop: 0 }}>"{tr(notaCoach)}"</p>
        </>
      )}

      <p className="nota" style={{ marginTop: 20 }}>{t("Email e dati di fatturazione restano privati: il coach non li vede mai da qui.")}</p>
    </div>
  );
}

function SchedaPilota({ vaiPercorso, iracingCollegato, setIracingCollegato, identita, setIdentita }) {
  const [anteprima, setAnteprima] = useState(false);
  // numero, foto e banda vivono in App: li usano anche altre schermate
  // (il grafico dei risultati prende il colore della banda)
  const { numero, foto, banda } = identita;
  const setNumero = (v) => setIdentita({ ...identita, numero: v });
  const setFoto = (v) => setIdentita({ ...identita, foto: v });
  const setBanda = (v) => setIdentita({ ...identita, banda: v });

  // iRating e licenza dichiarati, finché iRacing non riapre il collegamento
  const [irDich, setIrDich] = useState(modoLive ? "" : String(PILOTA_DEMO.ir));
  const [licDich, setLicDich] = useState(modoLive ? "" : String(PILOTA_DEMO.licenza).charAt(0));
  const [irErrore, setIrErrore] = useState(anyOf(null));
  useEffect(() => {
    if (!modoLive) return;
    api("GET", "/api/pilota/profilo").then((p) => {
      if (p?.irating) setIrDich(String(p.irating));
      if (p?.licenza) setLicDich(p.licenza);
    }).catch(() => {});
  }, []);
  const salvaIr = async (ir, lic) => {
    if (!modoLive) return;
    setIrErrore(null);
    try { await api("PUT", "/api/pilota/irating", { corpo: { irating: ir ? Number(ir) : null, licenza: lic || null } }); }
    catch (e) { setIrErrore(e); }
  };
  const etichettaIR = iracingCollegato && !modoLive
    ? <EtichettaIR ir={PILOTA_DEMO.ir} lic={String(PILOTA_DEMO.licenza).charAt(0)} verificato taglia="lg" />
    : <EtichettaIR ir={irDich} lic={licDich} taglia="lg" />;

  // 2. cosa guido — dichiarate dal pilota, alimentano il matching
  const [vetture, setVetture] = useState(["Ferrari 296 GT3"]);
  const [vetturaDaAggiungere, setVetturaDaAggiungere] = useState(TUTTE);
  const aggiungiVettura = () => {
    if (vetturaDaAggiungere !== TUTTE && !vetture.includes(vetturaDaAggiungere))
      setVetture((prev) => [...prev, vetturaDaAggiungere]);
  };
  const rimuoviVettura = (v) => setVetture((prev) => prev.filter((x) => x !== v));

  // serie della stagione in corso che il pilota corre: il coach sa su che
  // piste preparare le sessioni. Aggiungere una serie propone anche le sue
  // vetture, se il pilota non ne ha ancora indicata nessuna di quelle.
  const stagione = stagioneInCorso();
  const [serieCorse, setSerieCorse] = useState(
    stagione.serie.filter((x) => x.nome.startsWith("GT Sprint Series")).map((x) => x.id));
  const aggiungiSerie = (id) => {
    const sr = stagione.serie.find((x) => x.id === id);
    if (!sr || serieCorse.includes(id)) return;
    setSerieCorse((prev) => [...prev, id]);
    if (!sr.auto.some((a) => vetture.includes(a)) && sr.auto.length === 1)
      setVetture((prev) => [...prev, sr.auto[0]]);
  };
  const rimuoviSerie = (id) => setSerieCorse((prev) => prev.filter((x) => x !== id));

  // 3. obiettivi — stessa tassonomia e stesso limite del filtro coach
  const [obiettivi, setObiettivi] = useState(["gomme", "passo_gara"]);
  const toggleObiettivo = (k) =>
    setObiettivi((prev) => {
      if (prev.includes(k)) return prev.filter((x) => x !== k);
      if (prev.length >= MAX_OBIETTIVI) return prev;
      return [...prev, k];
    });
  const [irTarget, setIrTarget] = useState("");

  // 4. logistica per l'abbinamento
  const [fasceOrarie, setFasceOrarie] = useState(["Weekend giorno", "Weekend sera"]);
  const toggleFasciaOraria = (v) =>
    setFasceOrarie((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]));
  const [lingua, setLingua] = useState("it");
  const [fuso, setFuso] = useState("Europe/Rome");

  // 5. postazione, opzionale
  const [base, setBase] = useState({ marca: "", modello: "" });
  const [pedali, setPedali] = useState({ marca: "", modello: "" });
  const [postazione, setPostazione] = useState("");

  // 6. nota libera per il coach
  const [notaCoach, setNotaCoach] = useState("");

  // 7. mini-riepilogo: rimanda a "Il mio percorso", non lo duplica
  const coachAttuale = COACHES.find((c) => c.id === perc().coachAttualeId);

  // completezza: le voci che servono davvero al coach per preparare la prima
  // sessione. Ogni voce mancante è un link alla sua sezione.
  const voci = [
    { id: "sp-iracing", l: t("Collega iRacing"), ok: iracingCollegato },
    { id: "sp-guido", l: t("Vetture e serie"), ok: vetture.length > 0 && serieCorse.length > 0 },
    { id: "sp-obiettivi", l: t("Obiettivi"), ok: obiettivi.length > 0 },
    { id: "sp-quando", l: t("Quando puoi"), ok: fasceOrarie.length > 0 },
    { id: "sp-postazione", l: t("Postazione"), ok: !!(base.marca || pedali.marca) },
    { id: "sp-nota", l: t("Nota per il coach"), ok: notaCoach.trim().length > 0 },
  ];
  const fatte = voci.filter((v) => v.ok).length;

  if (anteprima)
    return (
      <div className="w">
        <div className="paginaTesta"><h1 className="paginaTitolo">{t("Anteprima della tua scheda")}</h1></div>
        <div style={{ margin: "16px 0" }}>
          <button className="b b-ghost" onClick={() => setAnteprima(false)}>{t("← Torna a modificare")}</button>
        </div>
        <AnteprimaScheda
          iracingCollegato={iracingCollegato} vetture={vetture} obiettivi={obiettivi} irTarget={irTarget}
          fasceOrarie={fasceOrarie} lingua={lingua} fuso={fuso} serieCorse={serieCorse}
          base={base} pedali={pedali} postazione={postazione}
          notaCoach={notaCoach} numero={numero} foto={foto} banda={banda}
        />
      </div>
    );

  return (
    <div className="w colonna">
      <div className="paginaTesta">
        <h1 className="paginaTitolo">{t("Scheda Pilota")}</h1>
        <span className="paginaConta">{tr(PILOTA_DEMO.nome)}</span>
      </div>
      <p className="nota" style={{ marginTop: 0 }}>{t("Chi sei, cosa guidi e cosa vuoi dal coaching: è quello che il coach vede quando siete abbinati. Le modifiche si salvano da sole.")}</p>

      <div className="completa" data-piena={fatte === voci.length ? "1" : "0"}>
        <div className="completaTesta">
          <b>{fatte === voci.length ? t("Scheda completa") : t("Scheda completa al {0}%", Math.round((fatte / voci.length) * 100))}</b>
          <button className="b b-ghost" onClick={() => setAnteprima(true)}>{t("Vedi come la vede il coach")}</button>
        </div>
        <div className="completaBarra" aria-hidden="true"><span style={{ width: `${(fatte / voci.length) * 100}%` }} /></div>
        {fatte < voci.length && (
          <p className="nn completaManca">{t("Manca:")}{" "}{voci.filter((v) => !v.ok).map((v, i) => (
              <React.Fragment key={v.id}>{i > 0 && " · "}<a href={`#${v.id}`}>{tr(v.l)}</a></React.Fragment>
            ))}
          </p>
        )}
      </div>

      <div className="stit"><span>{t("Come compari")}</span></div>
      <EditorIdentita numero={numero} setNumero={setNumero} foto={foto} setFoto={setFoto} nome={PILOTA_DEMO.nome}
                      banda={banda} setBanda={setBanda} accanto={etichettaIR} />

      {/* 1. identità verificata — strato 2 */}
      <div className="stit" id="sp-iracing"><span>{STAT_ALLIEVI ? t("Identità verificata") : t("Il tuo livello")}</span></div>
      {iracingCollegato && STAT_ALLIEVI ? (
        <div className="blocco">
          <div className="riga"><span>{t("Account iRacing")}</span><b className="mn" style={{ color: "var(--verde)" }}>{t("Collegato")}</b></div>
          <div className="riga"><span>{t("iRating")}</span><b className="mn" style={{ color: "var(--verde)" }}>{tr(PILOTA_DEMO.ir)}</b></div>
          <div className="riga"><span>{t("Licenza")}</span><b className="mn">{tr(PILOTA_DEMO.licenza)}</b></div>
          <div className="riga"><span>{t("Su CORDA da")}</span><b className="mn">{tr(PILOTA_DEMO.anniPiattaforma)}{" "}{t("anni")}</b></div>
        </div>
      ) : (
        <div className={STAT_ALLIEVI ? "lockbox" : "blocco"}>
          {STAT_ALLIEVI ? <>
            <div className="eyebrow">{t("Da collegare")}</div>
            <p style={{ marginTop: 10, color: "var(--grigio)", fontSize: 14.5, lineHeight: 1.6 }}>{t("Collega il tuo account iRacing per verificare identità, iRating, licenza e Safety Rating: è quello che il coach vede quando siete abbinati, ed è quello che fa funzionare il matching con Consigliato/Neutro/Avviso.")}</p>
            <button className="b b-blu" style={{ marginTop: 14 }} onClick={() => setIracingCollegato?.(true)}>{t("Collega il tuo account iRacing")}</button>
            <p className="nota" style={{ marginTop: 18 }}>{t("Intanto puoi scrivere tu iRating e licenza: il coach li vede accanto alla tua targa come «dichiarato», finché non colleghi l'account.")}</p>
          </> : <p className="nota" style={{ marginTop: 0 }}>{t("Facoltativo: scrivi iRating e licenza, così il coach sa da dove parti. Li vede accanto alla tua targa come «dichiarato».")}</p>}
          <div className="irDichiarato">
            <div className="campo">
              <label htmlFor="irDich">{t("Il tuo iRating")}</label>
              <input id="irDich" className="mn" inputMode="numeric" maxLength={5} placeholder="1350" value={irDich}
                     onChange={(e) => setIrDich(e.target.value.replace(/[^0-9]/g, "").slice(0, 5))}
                     onBlur={() => salvaIr(irDich, licDich)} />
            </div>
            <div className="campo">
              <label htmlFor="licDich">{t("Licenza")}</label>
              <select id="licDich" value={licDich} onChange={(e) => { setLicDich(e.target.value); salvaIr(irDich, e.target.value); }}>
                <option value="">—</option>
                {["R", "D", "C", "B", "A", "P"].map((l) => <option key={l} value={l}>{l === "P" ? "Pro" : l}</option>)}
              </select>
            </div>
          </div>
          {irErrore && <ErroreBox e={irErrore} onChiudi={() => setIrErrore(null)} />}
        </div>
      )}

      {/* 2. cosa guido — strato 1, in parte dichiarato */}
      <div className="stit" id="sp-guido"><span>{t("Cosa guidi")}</span></div>
      <div className="campo">
        <label>{t("Aggiungi una vettura")}</label>
        <div style={{ display: "flex", gap: 8 }}>
          <select value={vetturaDaAggiungere} onChange={(e) => setVetturaDaAggiungere(e.target.value)}>
            <option value={TUTTE}>{tr(TUTTE)}</option>
            {gruppiDi("tutte").map(([nome, auto], i) => (
              <optgroup label={nome} key={`${nome}-${i}`}>
                {auto.map((a) => <option value={a} key={a}>{tr(a)}</option>)}
              </optgroup>
            ))}
          </select>
          <button className="b b-ghost" type="button" onClick={aggiungiVettura} style={{ flex: "none" }}>{t("Aggiungi")}</button>
        </div>
      </div>
      {vetture.length > 0 && (
        <div className="chips" style={{ marginBottom: 6 }}>
          {vetture.map((v) => (
            <span className="chip" key={v} style={{ cursor: "pointer" }} onClick={() => rimuoviVettura(v)}
                  title={t("Tocca per togliere")}>{tr(v)} ×</span>
          ))}
        </div>
      )}
      <p className="aiuto">{t("Serve a mostrarti i coach che conoscono le tue vetture.")}</p>

      <div className="campo" style={{ marginTop: 16 }}>
        <label htmlFor="spSerie">{t("Serie che corri ·")}{" "}{tr(stagione.nome)}</label>
        <SelectSerie id="spSerie" stagione={stagione} value="" onChange={aggiungiSerie}
                     vuota={t("Aggiungi una serie")} escludi={serieCorse} />
      </div>
      {serieCorse.length > 0 ? (
        <div className="serieCorse">
          {serieCorse.map((id) => {
            const sr = stagione.serie.find((x) => x.id === id);
            if (!sr) return null;
            const ora = settimanaInCorso(sr);
            return (
              <div className="serieRiga" key={id}>
                <div>
                  <b>{tr(sr.nome)}</b>
                  <span className="aiuto">
                    {ora >= 0 ? t("Settimana {0}: {1}", sr.sett[ora][0], sr.sett[ora][2]) : t("Parte il {0}: {1}", dataBreve(sr.sett[0][1]), sr.sett[0][2])}
                  </span>
                </div>
                <button className="apri" onClick={() => rimuoviSerie(id)} aria-label={t("Togli {0}", sr.nome)}>{t("Togli")}</button>
              </div>
            );
          })}
        </div>
      ) : <p className="aiuto">{t("Nessuna serie. Indicale: il coach saprà su che piste prepararti.")}</p>}

      {/* 3. obiettivi — strato 1 */}
      <div className="stit" id="sp-obiettivi"><span>{t("Obiettivi")}</span></div>
      <div className="campo">
        <label>{t("Cosa vuoi dal coaching · fino a")}{" "}{tr(MAX_OBIETTIVI)}</label>
        <div className="checkgrid">
          {OBIETTIVI.map((o) => {
            const on = obiettivi.includes(o.k);
            return (
              <OpzioneCheck key={o.k} checked={on} disabled={!on && obiettivi.length >= MAX_OBIETTIVI}
                            onChange={() => toggleObiettivo(o.k)}>
                {tr(o.l)}
              </OpzioneCheck>
            );
          })}
        </div>
        <p className="nn" style={{ marginTop: 8 }}>
          {obiettivi.length === 0 ? t("Nessuno selezionato · fino a {0}", MAX_OBIETTIVI) : t("{0}/{1} selezionati", obiettivi.length, MAX_OBIETTIVI)}
        </p>
      </div>
      <div className="campo">
        <label>{t("iRating obiettivo · opzionale")}</label>
        <input type="number" min="0" inputMode="numeric" value={irTarget}
               onChange={(e) => setIrTarget(e.target.value)} placeholder={t("es. 3000")} />
      </div>

      {/* 4. logistica — strato 1, critica per l'abbinamento */}
      <div className="stit" id="sp-quando"><span>{t("Quando puoi allenarti")}</span></div>
      <div className="campo">
        <label>{t("Fasce orarie")}</label>
        <div className="checkgrid">
          {FASCE_ORARIE.map((v) => (
            <OpzioneCheck key={v} checked={fasceOrarie.includes(v)} onChange={() => toggleFasciaOraria(v)}>
              {tr(v)}
            </OpzioneCheck>
          ))}
        </div>
      </div>
      <div className="campo">
        <label>{t("Lingua preferita")}</label>
        <select value={lingua} onChange={(e) => setLingua(e.target.value)}>
          {LINGUE.map((l) => <option key={l.k} value={l.k}>{tr(l.l)}</option>)}
        </select>
      </div>
      <div className="campo">
        <label>{t("Fuso orario")}</label>
        <select value={fuso} onChange={(e) => setFuso(e.target.value)}>
          {FUSI.map((f) => <option key={f} value={f}>{tr(f)}</option>)}
        </select>
      </div>

      {/* 5. postazione — strato 1, opzionale */}
      <div className="stit" id="sp-postazione"><span>{t("Postazione")}{" "}<span className="nn">{t("· opzionale")}</span></span></div>
      <SceltaPeriferica id="spBase" etichetta={t("Base volante")} catalogo={BASI} valore={base} setValore={setBase} />
      <SceltaPeriferica id="spPedali" etichetta={t("Pedaliera")} catalogo={PEDALIERE} valore={pedali} setValore={setPedali} />
      <div className="campo">
        <label htmlFor="spPostazione">{t("Dove guidi")}</label>
        <select id="spPostazione" value={postazione} onChange={(e) => setPostazione(e.target.value)}>
          <option value="">{t("Preferisco non dirlo")}</option>
          {POSTAZIONI.map((x) => <option value={x} key={x}>{tr(x)}</option>)}
          <option value={ALTRO}>{tr(ALTRO)}</option>
        </select>
      </div>

      {/* 6. nota per il coach — strato 1 */}
      <div className="stit" id="sp-nota"><span>{t("Nota per il coach")}</span></div>
      <div className="campo">
        <label>{t("Cosa vuoi migliorare")}</label>
        <textarea value={notaCoach} onChange={(e) => setNotaCoach(e.target.value)}
                  placeholder={t("Es. Vorrei lavorare soprattutto sulla gestione gomme in gara lunga.")} />
      </div>

      {/* 7. mini-riepilogo percorso — rimanda, non duplica */}
      <div className="stit"><span>{t("Il tuo percorso")}</span></div>
      <div className="metric" style={{ marginBottom: 20 }}>
        <div style={{ display: "flex", gap: 32, flexWrap: "wrap", alignItems: "baseline" }}>
          <div>
            <div className="kval" style={{ fontSize: 34 }}>{tr(PERCORSO.sessioniTotali)}</div>
            <div className="ccsm">{t("sessioni")}</div>
          </div>
          <div>
            <div className="kval" style={{ fontSize: 20 }}>{coachAttuale ? coachAttuale.nome : "—"}</div>
            <div className="ccsm">{t("coach attuale")}</div>
          </div>
        </div>
        <button className="b b-ghost" style={{ marginTop: 16 }} onClick={vaiPercorso}>{t("Vai al tuo percorso completo")}</button>
      </div>

      <p className="nota" style={{ marginBottom: 40 }}>{t("Il coach abbinato può vedere identità verificata, vetture, obiettivi, logistica, postazione e nota. Email e dati di fatturazione restano privati.")}</p>
    </div>
  );
}

function Percorso({
  vaiScheda, apriChat, nonLettiDi, note, setNote, iracingCollegato, setIracingCollegato, simulaMessaggioCoach,
  walletPerCoach, oreDisponibiliTotali, oreAllocateDi, prenotazioni, sessioniTotali,
  spostaSessione, cancellaSessione, sospendiTuttoConCoach, segnalaNoShow, risolviContestazione, onTerminaSessione,
  apriAcquistoOre, apriCalendario, confermaSessione = anyOf(null), ricarica = anyOf(null), confermaStanza = anyOf(null),
}) {
  // live: slot liberi per lo spostamento (dal server, prossimi 14 giorni)
  const [slotSposta, setSlotSposta] = useState(anyOf(null));
  const [rimborsoPer, setRimborsoPer] = useState(""); // coachId con il pannello rimborso aperto
  const [anteprima, setAnteprima] = useState(anyOf(null));
  const [erroreLoc, setErroreLoc] = useState(anyOf(null));
  const [invioLoc, setInvioLoc] = useState(false);
  const chiaveRimborso = useRef("");
  const apriSpostaLive = async (p) => {
    setSlotSposta(null); setErroreLoc(null);
    const da = new Date(), a = addGiorni(da, 14);
    try {
      const r = await api("GET", `/api/coach/${p.coachId}/calendario?da=${encodeURIComponent(da.toISOString())}&a=${encodeURIComponent(a.toISOString())}`);
      setSlotSposta(r.slot);
    } catch (e) { setErroreLoc(e); setSlotSposta([]); }
  };
  const etichettaIso = (iso) => { const d = new Date(iso); return `${fmtData(dataIso(d))} · ${String(d.getHours()).padStart(2, "0")}:00`; };
  const apriRimborso = async (coachId) => {
    if (rimborsoPer === coachId) { setRimborsoPer(""); return; }
    setRimborsoPer(coachId); setAnteprima(null); setErroreLoc(null);
    chiaveRimborso.current = `rimb-${coachId}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    try { setAnteprima(await api("GET", `/api/pilota/rimborsi/anteprima?coach_id=${coachId}`)); }
    catch (e) { setErroreLoc(e); }
  };
  const chiediRimborso = async (coachId, modo) => {
    setInvioLoc(true); setErroreLoc(null);
    try {
      await api("POST", "/api/pilota/rimborsi", { corpo: { coach_id: coachId, modo }, idempotente: chiaveRimborso.current });
      setRimborsoPer(""); setAnteprima(null);
      await ricarica?.();
    } catch (e) { setErroreLoc(e); }
    finally { setInvioLoc(false); }
  };
  const segnaCompito = async (c) => {
    if (!c.live) return setNote((prev) => prev.map((x) => (x.id === c.id ? { ...x, fatto: !x.fatto } : x)));
    try {
      await api("PATCH", `/api/compiti/${c.id}`, { corpo: { fatto: !c.fatto } });
      setNote((prev) => prev.map((x) => (x.id === c.id ? { ...x, fatto: !c.fatto } : x)));
    } catch (e) { setErroreLoc(e); }
  };
  const daConfermare = prenotazioni.filter((p) => p.stato === "da_confermare");

  // i compiti assegnati dal coach sono note con tipo "compito": si spuntano,
  // il resto resta archivio in lettura
  const compiti = note.filter((n) => n.tipo === "compito");
  const archivio = note.filter((n) => n.tipo !== "compito");
  const [ricaricaApertaPer, setRicaricaApertaPer] = useState(0); // coachId con il pannello offerte aperto, 0 = nessuno (gli id coach partono da 1)
  const [spostaAperto, setSpostaAperto] = useState(""); // id della prenotazione in modifica, "" = nessuna
  const [spostaScelto, setSpostaScelto] = useState(""); // slot scelto, in attesa di conferma
  const [cancellaConferma, setCancellaConferma] = useState(""); // id della prenotazione da confermare
  const [segnalaAperto, setSegnalaAperto] = useState(""); // id della prenotazione da segnalare come no-show
  const [sospendiAperto, setSospendiAperto] = useState(false);
  const [sospesoMsg, setSospesoMsg] = useState(false);
  // la prenotazione della stanza aperta, o null se nessuna — il cast JSDoc dà a
  // TS la forma vera dell'oggetto invece di bloccarlo su "null"
  const [sessioneAttiva, setSessioneAttiva] = useState(null);

  const chiediCancella = (id) => setCancellaConferma(id);
  const annullaCancella = () => setCancellaConferma("");
  const confermaCancella = (id) => {
    cancellaSessione(id);
    setCancellaConferma("");
  };

  const chiudiSposta = () => { setSpostaAperto(""); setSpostaScelto(""); };

  // lo slot scelto ("Gio 28 · 20:30") sostituisce interamente l'orario: la data
  // originale della prenotazione resta solo per l'ordinamento della lista.
  // Spostare non tocca il portafoglio: muove solo lo slot.
  const confermaSposta = (id, slot) => {
    spostaSessione(id, slot);
    chiudiSposta();
  };

  const sospendiTutto = () => {
    sospendiTuttoConCoach(coachAttuale?.id);
    setSospendiAperto(false);
    setSospesoMsg(true);
  };

  const coachAttuale = COACHES.find((c) => c.id === perc().coachAttualeId);
  const sessioniAllocate = prenotazioni.filter((p) => p.stato === "allocata");
  const sessioniInSospeso = prenotazioni.filter((p) => p.stato === "contestazione" || p.stato === "cancellata-addebitata");
  const prossimeSessioni = [...sessioniAllocate].sort((a, b) => a.data.localeCompare(b.data));
  // ogni coach con cui il pilota ha mai avuto ore (disponibili o comprate):
  // un'ora vale solo con il coach da cui è stata comprata, quindi la barra
  // "ore a disposizione" è per coach, non un saldo unico
  const walletDi = (coachId) => walletPerCoach[coachId] || { disponibili: 0, acquistateTotali: 0 };
  const coachConWallet = anyOf(Object.keys(walletPerCoach)
    .map((id) => COACHES.find((c) => String(c.id) === id))
    .filter(Boolean));
  // ogni sessione svolta vale DURATA_SESSIONE_ORE: piu' diretto e sempre
  // coerente che sottrarre disponibili+allocate dal totale storico (che
  // dovrebbe tornare uguale, ma dipende da cancellazioni/contestazioni
  // passate di cui qui non teniamo un registro separato)
  const oreUsate = sessioniTotali * DURATA_SESSIONE_ORE;

  // prenotazione "congelata" al click su Avvia sessione: resta stabile anche se
  // onTerminaSessione la segna nel frattempo come svolta, cosi' la schermata di
  // conferma non sparisce sotto i piedi dell'utente
  if (sessioneAttiva) {
    const s = anyOf(sessioneAttiva);
    return (
      <StanzaSessione
        prenotazione={s}
        coach={COACHES.find((c) => c.id === s.coachId)}
        chiudi={() => setSessioneAttiva(null)}
        onTermina={() => onTerminaSessione(s.id)}
        onConferma={confermaStanza}
        vaiScheda={vaiScheda}
      />
    );
  }

  return (
    <div className="w">
      <div className="paginaTesta"><h1 className="paginaTitolo">{t("Il mio percorso")}</h1></div>
      <div className="percorsoGrid">
      <div className="percorsoMain">
      {/* 5. calendario — sessioni di coaching e gare pianificate, due liste separate */}
      <div className="stit"><span>{t("Prossime sessioni di coaching")}</span></div>
      <div className="blocco">
        {prossimeSessioni.length === 0 && <p className="nota" style={{ marginTop: 0 }}>{t("Nessuna sessione in calendario.")}</p>}
        {prossimeSessioni.map((p) => {
          const co = COACHES.find((c) => c.id === p.coachId);
          const dataOrario = p.orario.includes("·") ? p.orario : `${fmtData(p.data)} · ${p.orario}`;
          const oreMancanti = p.live ? (new Date(p.rifFinestra).getTime() - Date.now()) / 3600000 : oreAllaSessione(p);
          const rimborsabile = oreMancanti >= FINESTRA_CANCELLAZIONE_ORE;
          return (
            <div key={p.id}>
              <div className="riga" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span><span className="dot" style={{ background: "var(--verde)" }} />{tr(dataOrario)}</span>
                  <span className="nn">{tr(co?.nome)}</span>
                </div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button className="azsess avvia" onClick={() => setSessioneAttiva(anyOf(p))}>{t("Avvia sessione")}</button>
                  <button className="azsess sposta"
                          onClick={() => (spostaAperto === p.id ? chiudiSposta() : (setSpostaAperto(p.id), setSpostaScelto(""), p.live && apriSpostaLive(p)))}>{t("Sposta")}</button>
                  <button className="azsess cancella" onClick={() => chiediCancella(p.id)}>{t("Cancella")}</button>
                </div>
                {/* si può segnalare solo da quando la sessione è cominciata */}
                {(!p.live || new Date(p.inizioIso).getTime() <= Date.now()) && (
                  <button className="apri" style={{ alignSelf: "flex-start", minHeight: 44, display: "flex", alignItems: "center" }}
                          onClick={() => setSegnalaAperto(segnalaAperto === p.id ? "" : p.id)}>{t("Il coach non si è presentato?")}</button>
                )}
              </div>

              {cancellaConferma === p.id && (
                <div className="notaBox distr" style={{ marginTop: 0, marginBottom: 14 }}>
                  <p><b>{t("Cancellare la sessione di")}{" "}{tr(dataOrario)}?</b></p>
                  <p>
                    {rimborsabile
                      ? t("Mancano più di {0} ore: l'ora torna nel tuo portafoglio e il coach non viene pagato per questo slot.", FINESTRA_CANCELLAZIONE_ORE)
                      : t("Mancano meno di {0} ore: l'ora resta scalata e il coach viene comunque pagato per lo slot bloccato.", FINESTRA_CANCELLAZIONE_ORE)}
                  </p>
                  <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
                    <button className="b b-distr" onClick={() => confermaCancella(p.id)}>{t("Conferma cancellazione")}</button>
                    <button className="b b-ghost" onClick={annullaCancella}>{t("Annulla")}</button>
                  </div>
                </div>
              )}

              {segnalaAperto === p.id && (
                <div className="notaBox ambra" style={{ marginTop: 0, marginBottom: 14 }}>
                  <p>
                    <b>{t("Segnalare che")}{" "}{tr(co?.nome)}{" "}{t("non si è presentato?")}</b>{" "}{t("L'ora resta congelata — né persa né restituita — finché non verifichiamo cosa è successo. Quando la stanza sessione traccerà le presenze in automatico, questo passaggio sparirà.")}</p>
                  <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
                    <button className="b b-blu" onClick={() => { segnalaNoShow(p.id); setSegnalaAperto(""); }}>{t("Conferma segnalazione")}</button>
                    <button className="b b-ghost" onClick={() => setSegnalaAperto("")}>{t("Annulla")}</button>
                  </div>
                </div>
              )}

              {spostaAperto === p.id && p.live && !spostaScelto && (
                <div style={{ marginBottom: 14 }}>
                  {!slotSposta && <p className="nota" aria-busy="true">{t("Carico gli slot liberi…")}</p>}
                  {slotSposta && slotSposta.length === 0 && <p className="nota">{t("Nessuno slot libero con questo coach nei prossimi 14 giorni.")}</p>}
                  {!rimborsabile && <p className="nota">{t("Mancano meno di {0} ore: anche dopo lo spostamento la sessione resta sotto la soglia di cancellazione della data originale.", FINESTRA_CANCELLAZIONE_ORE)}</p>}
                  <div className="slotgrid">
                    {(slotSposta || []).map((iso) => (
                      <button key={iso} className="slotchip" onClick={() => setSpostaScelto(iso)}>{tr(etichettaIso(iso))}</button>
                    ))}
                  </div>
                </div>
              )}
              {spostaAperto === p.id && !p.live && co && !spostaScelto && (
                <div className="slotgrid" style={{ marginTop: 0, marginBottom: 14 }}>
                  {co.slots.map((s) => (
                    <button key={s} className="slotchip" onClick={() => setSpostaScelto(s)}>{tr(s)}</button>
                  ))}
                </div>
              )}

              {spostaAperto === p.id && spostaScelto && (
                <div className="notaBox ambra" style={{ marginTop: 0, marginBottom: 14 }}>
                  <p><b>{t("Spostare la sessione a")}{" "}{tr(p.live ? etichettaIso(spostaScelto) : spostaScelto)}?</b>{" "}{t("Era fissata per")}{" "}{tr(dataOrario)}{t(". Lo spostamento non tocca il tuo portafoglio.")}</p>
                  <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
                    <button className="b b-blu" onClick={() => confermaSposta(p.id, spostaScelto)}>{t("Conferma spostamento")}</button>
                    <button className="b b-ghost" onClick={chiudiSposta}>{t("Annulla")}</button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {erroreLoc && <ErroreBox e={erroreLoc} onChiudi={() => setErroreLoc(null)} />}

      {daConfermare.length > 0 && (
        <>
          <div className="stit"><span>{t("Sessioni da confermare")}</span><span>{tr(daConfermare.length)}</span></div>
          <div className="blocco">
            <p className="nota" style={{ marginTop: 0 }}>{t("Conferma che la sessione si è svolta: è il momento in cui il coach viene pagato. Se non fai niente, si conferma da sola alla data indicata.")}</p>
            {daConfermare.map((p) => {
              const co = COACHES.find((c) => c.id === p.coachId);
              return (
                <div className="riga" key={p.id} style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                    <span>{tr(fmtData(p.data))} · {tr(p.orario)} · {tr(co?.nome || p.coachNome)}</span>
                    <span className="nn">{t("Conferma automatica il {0}", etichettaIso(p.confermaAutomaticaIl))}</span>
                  </div>
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    <button className="b b-blu" onClick={() => confermaSessione?.(p.id)}>{t("Confermo, si è svolta")}</button>
                    <button className="b b-ghost" onClick={() => setSegnalaAperto(segnalaAperto === p.id ? "" : p.id)}>{t("Il coach non si è presentato")}</button>
                  </div>
                  {segnalaAperto === p.id && (
                    <div className="notaBox ambra" style={{ marginTop: 0 }}>
                      <p><b>{t("Segnalare che")}{" "}{tr(co?.nome || p.coachNome)}{" "}{t("non si è presentato?")}</b>{" "}{t("L'ora resta congelata, né persa né restituita, finché CORDA non verifica cosa è successo. Il coach non viene pagato nel frattempo.")}</p>
                      <div style={{ display: "flex", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
                        <button className="b b-blu" onClick={() => { segnalaNoShow(p.id); setSegnalaAperto(""); }}>{t("Conferma segnalazione")}</button>
                        <button className="b b-ghost" onClick={() => setSegnalaAperto("")}>{t("Annulla")}</button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {sessioniInSospeso.length > 0 && (
        <>
          <div className="stit"><span>{t("Sessioni in sospeso")}</span></div>
          <div className="blocco">
            <p className="nota" style={{ marginTop: 0 }}>{t("Ore congelate o addebitate che restano visibili finché non sono chiuse — nulla qui si perde in silenzio.")}</p>
            {sessioniInSospeso.map((p) => {
              const co = COACHES.find((c) => c.id === p.coachId);
              const dataOrario = p.orario.includes("·") ? p.orario : `${fmtData(p.data)} · ${p.orario}`;
              const inContestazione = p.stato === "contestazione";
              return (
                <div className="riga" key={p.id} style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                    <span>{tr(dataOrario)} · {tr(co?.nome)}</span>
                    <span className={`stato stato-${inContestazione ? "avviso" : "neutro"}`}>
                      {inContestazione ? t("In contestazione") : t("Cancellata · ora addebitata")}
                    </span>
                  </div>
                  {inContestazione && p.live && (
                    <p className="nota" style={{ marginTop: 0 }}>{t("La segnalazione è in verifica da CORDA: ti scriviamo appena è chiusa.")}</p>
                  )}
                  {inContestazione && !p.live && (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button className="b b-ghost" style={{ fontSize: 12.5 }}
                              onClick={() => risolviContestazione(p.id, "no-show")}>{t("(demo) Conferma no-show: restituisce l'ora")}</button>
                      <button className="b b-ghost" style={{ fontSize: 12.5 }}
                              onClick={() => risolviContestazione(p.id, "regolare")}>{t("(demo) Risolvi: sessione regolare")}</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* 6a. compiti assegnati dal coach — spuntabili, non un archivio.
         Sono le STESSE voci che il coach vede nella sua area (tipo:
         "compito"): quando le spunti qui, di là risultano svolte. */}
      <div className="stit"><span>{t("Compiti dal coach")}</span><span>{tr(compiti.filter((c) => !c.fatto).length)}{" "}{t("da fare")}</span></div>
      <div className="blocco">
        {compiti.length === 0 && <p className="nota" style={{ marginTop: 0 }}>{t("Nessun compito assegnato.")}</p>}
        {compiti.map((c) => {
          const co = COACHES.find((x) => x.id === c.coachId);
          return (
            <div key={c.id} style={{ padding: "6px 0" }}>
              <OpzioneCheck checked={!!c.fatto}
                            onChange={() => segnaCompito(c)}>
                <span>{tr(c.testo)}</span>
              </OpzioneCheck>
              <div className="recmeta" style={{ marginTop: 4 }}>
                <span>{tr(co?.nome)}</span><span>{tr(fmtData(c.data))}</span>{c.pista && <span>· {tr(c.pista)}</span>}
              </div>
            </div>
          );
        })}
      </div>

      {/* 6b. note & consigli del coach — archivio in lettura */}
      <div className="stit"><span>{t("Note & consigli del coach")}</span></div>
      <div className="blocco" style={{ marginBottom: 40 }}>
        {archivio.length === 0 && <p className="nota" style={{ marginTop: 0 }}>{t("Ancora nessuna nota.")}</p>}
        {archivio.map((n) => {
          const co = COACHES.find((c) => c.id === n.coachId);
          return (
            <div className="recens" key={n.id}>
              <div className="recmeta">
                <span>{tr(co?.nome)}</span><span>{tr(fmtData(n.data))}</span>{n.pista && <span>· {tr(n.pista)}</span>}
                <span className={`origineTag ${n.origine === "coach" || n.live ? "coach" : ""}`}>
                  {n.origine === "coach" || n.live ? t("Dal coach") : t("Da chat")}
                </span>
              </div>
              <p>{tr(n.testo)}</p>
            </div>
          );
        })}
      </div>
      </div>
      <aside className="percorsoLato">
      {/* 1. riga-titolo: sintesi del percorso — solo dati CORDA finché non c'è iRacing */}
      <div className="stit"><span>{t("Il tuo percorso")}</span></div>
      <div className="metric">
        <div className="eyebrow">{t("Da quando fai coaching")}</div>
        <div style={{ display: "flex", gap: 32, flexWrap: "wrap", marginTop: 12, alignItems: "baseline" }}>
          <div>
            <div className="kval" style={{ fontSize: 34 }}>{tr(sessioniTotali)}</div>
            <div className="ccsm">{t("sessioni")}</div>
          </div>
          <div>
            <div className="kval" style={{ fontSize: 34 }}>{tr(oreUsate)}</div>
            <div className="ccsm">{t("ore di coaching")}</div>
          </div>
        </div>
        <p className="nota">{t("Il guadagno di iRating comparirà qui appena colleghi il tuo account iRacing.")}</p>
      </div>

      {/* 2. coach attuale + storico — il tuo percorso, non una classifica */}
      <div className="stit"><span>{t("Il tuo coach")}</span></div>
      <div className="blocco">
        {coachAttuale ? (
          <>
            <div className="cctop">
              <Identita numero={coachAttuale.numero} foto={coachAttuale.foto} cat={coachAttuale.cat[0]} nome={coachAttuale.nome} taglia="lg" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="ccnome">{tr(coachAttuale.nome)}</div>
                <div className="ccsub">{t("Dal")}{" "}{tr(fmtData(perc().dalCoachAttuale))} · {tr(perc().sessioniConAttuale)}{" "}{t("sessioni insieme")}</div>
              </div>
            </div>
            <p className="nota">
              <b className="mn" style={{ color: walletDi(coachAttuale.id).disponibili > 0 ? "var(--verde)" : "var(--distr2)" }}>
                {tr(walletDi(coachAttuale.id).disponibili)}{" "}{t("ore disponibili")}</b>{" "}{t("con")}{" "}{tr(coachAttuale.nome)}.
              {oreAllocateDi(coachAttuale.id) > 0 && t(" {0} già allocate su sessioni prenotate.", oreAllocateDi(coachAttuale.id))}
            </p>
            <div style={{ marginTop: 16, display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button className="b b-blu" onClick={() => vaiScheda?.(coachAttuale)}>{t("Vai al suo profilo")}</button>
              <button className="b b-ghost" onClick={() => apriChat?.(coachAttuale.id)}>{t("Messaggia")}{nonLettiDi?.(coachAttuale.id) > 0 && <span className="badge">{tr(nonLettiDi(coachAttuale.id))}</span>}
              </button>
              <button className="b b-ghost" onClick={() => setSospendiAperto(true)}>{t("Sospendi")}</button>
            </div>

            {sospendiAperto && (
              <div className="notaBox distr" style={{ marginTop: 14 }}>
                <p>
                  <b>{t("Sospendere il coaching con")}{" "}{tr(coachAttuale.nome)}?</b>{" "}{t("Tutte le sessioni prenotate con lui verranno cancellate. Il vostro storico resta comunque visibile.")}</p>
                <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
                  <button className="b b-distr" onClick={sospendiTutto}>{t("Conferma sospensione")}</button>
                  <button className="b b-ghost" onClick={() => setSospendiAperto(false)}>{t("Annulla")}</button>
                </div>
              </div>
            )}
            {sospesoMsg && (
              <p className="nota">{t("Tutte le sessioni prenotate con")}{" "}{tr(coachAttuale.nome)}{" "}{t("sono state cancellate.")}</p>
            )}
            {!anyOf(coachAttuale).live && <p className="nota">
              <button className="msgAzione" style={{ fontSize: 11.5 }}
                      onClick={() => simulaMessaggioCoach?.(coachAttuale.id, t("Ti andrebbe di anticipare la sessione a domani?"))}>{t("↻ Simula un messaggio in arrivo dal coach (demo)")}</button>
            </p>}
          </>
        ) : (
          <p className="nota" style={{ marginTop: 0 }}>{t("Non hai ancora un coach attivo.")}</p>
        )}
      </div>

      {perc().storicoCoach.length > 0 && (
        <>
          <div className="stit"><span>{t("Con chi hai lavorato prima")}</span></div>
          <div className="blocco">
            {perc().storicoCoach.map((s, i) => {
              const co = COACHES.find((c) => c.id === s.coachId);
              if (!co) return null;
              return (
                <div className="storicoRiga" key={i}>
                  <span>{tr(co.nome)} <span className="nn">· {tr(s.periodo)}</span></span>
                  <span>
                    <b className="mn" style={{ color: "var(--verde)" }}>+{tr(s.irGuadagnato)}{" "}{t("iR")}</b>{" "}
                    <span className="nn">· {tr(s.sessioni)}{" "}{t("sessioni ·")}{" "}{s.auto.map(tr).join(", ")}</span>
                  </span>
                </div>
              );
            })}
            <p className="nota">{t("È il tuo percorso, non una classifica: questi numeri restano tuoi.")}</p>
          </div>
        </>
      )}

      {/* 4. ore acquistate — un portafoglio per coach, un'ora vale solo con
         chi l'ha venduta. Il totale qui sotto è solo un riepilogo a colpo
         d'occhio: quello che si spende resta sempre il saldo di un coach */}
      <div className="stit"><span>{t("Le tue ore per coach")}</span></div>
      {coachConWallet.length === 0 ? (
        <div className="blocco">
          <p className="nota" style={{ marginTop: 0 }}>{t("Non hai ancora comprato ore da nessun coach. Vai sul profilo di un coach e scegli un pacchetto per iniziare.")}</p>
        </div>
      ) : (
        <>
          <p className="nota" style={{ marginTop: 0 }}>
            <b className="mn">{tr(oreDisponibiliTotali)}</b>{" "}{t("ore disponibili in totale su")}{" "}{tr(coachConWallet.length)}
            {coachConWallet.length === 1 ? t(" coach") : t(" coach diversi")}{" "}{t("· riepilogo, non un saldo unico: ogni ora vale solo con il coach da cui è stata comprata. Tetto:")}{" "}{tr(TETTO_ORE_MENSILI)}{" "}{t("ore al mese in tutto.")}</p>
          {coachConWallet.map((c) => {
            const w = walletDi(c.id);
            const allocate = oreAllocateDi(c.id);
            return (
              <div className="blocco" key={c.id} style={{ marginBottom: 14 }}>
                <div style={{ display: "flex", gap: 32, flexWrap: "wrap", alignItems: "baseline" }}>
                  <div>
                    <div className="ccbig oreSaldo mn">{tr(w.disponibili)}{" "}{t("ore disponibili")}</div>
                    <div className="ccsm">{t("con")}{" "}{tr(c.nome)}{!c.live && <>, {tr(w.acquistateTotali)}{" "}{t("acquistate in totale")}</>}</div>
                  </div>
                  {allocate > 0 && (
                    <div>
                      <div className="kval" style={{ fontSize: 22 }}>{tr(allocate)}</div>
                      <div className="ccsm">{t("allocate su sessioni prenotate")}</div>
                    </div>
                  )}
                </div>
                <div className="orebar"><div className="orebarfill" style={{ width: `${Math.min(100, (w.disponibili / TETTO_ORE_MENSILI) * 100)}%` }} /></div>
                {w.disponibili === 0 && (
                  <p className="nota">{t("Nessuna ora disponibile con")}{" "}{tr(c.nome)}{t(": ricarica per prenotare la prossima sessione.")}</p>
                )}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
                  <button className="b b-ghost"
                          onClick={() => setRicaricaApertaPer((v) => (v === c.id ? 0 : c.id))}>
                    {ricaricaApertaPer === c.id ? t("Chiudi") : t("Ricarica ore")}
                  </button>
                  <button className="b b-blu" disabled={w.disponibili === 0}
                          onClick={() => apriCalendario?.(c)}>{t("Alloca ore")}</button>
                  {c.live && w.disponibili > 0 && (
                    <button className="b b-ghost" onClick={() => apriRimborso(c.id)}>{rimborsoPer === c.id ? t("Chiudi") : t("Rimborso ore non usate")}</button>
                  )}
                </div>
                {rimborsoPer === c.id && (
                  <div className="notaBox" style={{ marginTop: 14 }}>
                    {!anteprima && !erroreLoc && <p aria-busy="true">{t("Calcolo il rimborso…")}</p>}
                    {anteprima && (
                      <>
                        <p><b>{t("Rimborso di {0} ore non usate con {1}", anteprima.ore, c.nome)}</b></p>
                        <p>{t("Le ore già usate vengono ricalcolate al prezzo del pacchetto che avresti comprato per quelle ore; ti restituiamo la differenza.")}</p>
                        <div className="riga"><span>{t("Come credito CORDA (senza trattenute)")}</span><b className="mn">{tr((anteprima.credito.credito_cents / 100).toFixed(2))} €</b></div>
                        <div className="riga"><span>{t("Sulla carta")}{anteprima.contanti.trattenuta_cents > 0 && <> ({t("trattenuta del {0}%", anteprima.contanti.regole.trattenuta_contanti_bp / 100)}: {tr((anteprima.contanti.trattenuta_cents / 100).toFixed(2))} €)</>}</span><b className="mn">{tr((anteprima.contanti.contanti_cents / 100).toFixed(2))} €</b></div>
                        {anteprima.contanti.righe.some((r) => r.recesso) && <p className="liveNota">{t("Sei entro {0} giorni dall'acquisto (recesso): sulla carta nessuna trattenuta, e ti restituiamo anche il costo di servizio delle ore non usate.", anteprima.contanti.regole.recesso_giorni)}</p>}
                        {anteprima.contanti.righe.some((r) => !r.recesso && r.servizio_cents > 0) && <p className="liveNota">{t("Il costo di servizio pagato all'acquisto non si rimborsa dopo i {0} giorni di recesso.", anteprima.contanti.regole.recesso_giorni)}</p>}
                        {anteprima.contanti.credito_cents > 0 && <p className="liveNota">{t("La parte pagata con credito CORDA ({0} €) torna comunque come credito.", (anteprima.contanti.credito_cents / 100).toFixed(2))}</p>}
                        {anteprima.ore === 0 && <p className="liveNota">{t("Le ore già allocate su sessioni prenotate non si rimborsano: cancella prima le sessioni.")}</p>}
                        <div style={{ display: "flex", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
                          <button className="b b-blu" disabled={invioLoc} onClick={() => chiediRimborso(c.id, "credito")}>{t("Ricevi come credito")}</button>
                          <button className="b b-ghost" disabled={invioLoc} onClick={() => chiediRimborso(c.id, "contanti")}>{t("Rimborso sulla carta")}</button>
                        </div>
                      </>
                    )}
                  </div>
                )}
                {ricaricaApertaPer === c.id && (
                  <div className="offerteGrid">
                    {c.offerte.map((o, i) => (
                      <div className="offertaCard" key={i}>
                        <div className="kval" style={{ fontSize: 22 }}>{tr(o.ore)}{" "}{t("ore")}</div>
                        <div className="ccsm">{tr(eur2(o.totale ?? o.prezzo))}{" "}{t("€ totali")}</div>
                        {o.servizio > 0 && <div className="ccsm" style={{ fontSize: 11.5 }}>{t("costo di servizio incluso")}</div>}
                        <button className="b b-blu" style={{ marginTop: 10, width: "100%" }}
                                onClick={() => apriAcquistoOre(c, o)}>{ACCESSO_ANTICIPATO ? t("Avvisami all'apertura") : t("Compra")}</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}

      {STAT_ALLIEVI && <>
      {/* 3. dati iRacing — strato 2 */}
      <div className="stit"><span>{t("I tuoi dati iRacing")}</span></div>
      {iracingCollegato ? (
        <div className="blocco">
          <div className="riga"><span>{t("Account iRacing")}</span><b className="mn" style={{ color: "var(--verde)" }}>{t("Collegato")}</b></div>
          <p className="nota">{t("Il tuo iR in alto ora è verificato via API. Curva iRating, ultime gare con overlay coaching e licenza/Safety Rating arriveranno qui appena l'integrazione è pronta.")}</p>
        </div>
      ) : (
        <div className="lockbox">
          <div className="eyebrow">{t("Da collegare")}</div>
          <p style={{ marginTop: 10, color: "var(--grigio)", fontSize: 14.5, lineHeight: 1.6 }}>{t("Collega il tuo account iRacing per sbloccare qui la tua curva iRating, le ultime gare — con il confronto prima/dopo ogni sessione di coaching — e la tua licenza e Safety Rating. Il tuo iR qui sopra è per ora autodichiarato: appena colleghi l'account diventa verificato.")}</p>
          <button className="b b-blu" style={{ marginTop: 14 }} onClick={() => setIracingCollegato?.(true)}>{t("Collega il tuo account iRacing")}</button>
        </div>
      )}
      </>}

      </aside>
      </div>
    </div>
  );
}

/* ==========================================================================
   AREA COACH
   ==========================================================================
   Demo approfondita, pensata per essere mostrata a coach reali: dati finti ma
   plausibili, tutto navigabile, niente backend. Regola di onestà applicata in
   modo sistematico: ciò che oggi NON è realmente operativo porta l'etichetta
   "Anteprima" (vedi TagAnteprima) — un coach che entra e scopre da solo che
   una funzione non c'è non torna indietro.

   Cosa è davvero funzionante in questa demo (stato React, niente finzione):
   modifica profilo, regole di disponibilità (che alimentano DAVVERO il
   calendario lato pilota), offerte di ore, note indicizzate e ricerca, piano
   di lavoro, compiti (che arrivano DAVVERO nel percorso del pilota), scheda
   di preparazione, riepilogo post-sessione, chat, lista d'attesa, estratto
   compensi e contatore fiscale.
   Cosa è marcato "Anteprima": sincronizzazione calendario esterno, telemetria,
   tutto ciò che dipende dall'integrazione iRacing (curva iRating, gare corse),
   invio reale di promemoria e messaggi di gruppo, generazione di ricevute e
   export, contatore visite del link pubblico, pagamenti e abbonamento.
   ------------------------------------------------------------------------ */

const COACH_DEMO_ID = 1; // Marco Bertolini, lo stesso coach della demo pilota
const ANNO_DEMO = "2026"; // anno di riferimento dei dati demo
const MESE_DEMO = "2026-08"; // mese "corrente" della demo

/* ---- variabili di configurazione: una riga da cambiare, mai numeri sparsi ----
   SOGLIA_FISCALE_EUR è la soglia oltre cui, per un compenso occasionale, in
   Italia serve aprire la partita IVA. Il valore qui è un PROMEMORIA, non una
   consulenza: va confermato con un commercialista prima di mostrarlo come
   definitivo (l'avvertenza è scritta anche in pagina, accanto al contatore). */
const SOGLIA_FISCALE_EUR = 5000;
const AVVISO_SOGLIA_PCT = 0.7; // sopra questa quota della soglia scatta l'avviso
const LIMITE_ALLIEVI_FREE = 5;
const SETTIMANE_RISCHIO_ABBANDONO = 3;
const PROMEMORIA_ORE = [24, 1]; // quanto prima avvisare l'allievo
const COMMISSIONI_PIANO = { free: COMMISSIONE_CORDA_PCT, pro: 0.12, ultra: 0.09 };
const PIANO_COACH_DEMO = "free"; // il piano con cui il coach della demo sta guardando

const PIANI = [
  {
    id: "free", nome: "Free", prezzo: 0,
    riga: "Fino a {0} allievi attivi",
    funzioni: ["Profilo e pagina pubblica", "Disponibilità e slot", "Offerte di ore",
      "Chat con gli allievi", "Stanza sessione", "Elenco allievi e note libere",
      "Riscossione, ricevute e contatore fiscale", "Promemoria automatici agli allievi",
      "Link pubblico condivisibile", "Storico risultati"],
  },
  {
    id: "pro", nome: "Pro", prezzo: 19,
    riga: "Allievi illimitati",
    funzioni: ["Scheda di preparazione sessione", "Riepilogo post-sessione precompilato",
      "Note indicizzate per argomento e circuito", "Piano di lavoro e compiti",
      "Modelli di note riutilizzabili", "Sincronizzazione calendario esterno",
      "Regole di disponibilità ricorrenti", "Avviso allievi a rischio abbandono",
      "Lista d'attesa e promozioni", "Confronto progressi fra allievi",
      "Export per il commercialista", "Supporto prioritario"],
  },
  {
    id: "ultra", nome: "Ultra", prezzo: 49,
    riga: "Per accademie e team",
    funzioni: ["Dashboard telemetria e correlazione col percorso",
      "Gestione multi-coach / accademia", "Ruoli staff", "Gruppi di allievi"],
  },
];

// a quale piano appartiene una funzione: serve al segno discreto sparso
// nell'interfaccia (mai un blocco: nella demo si prova tutto)
const PIANO_DI = {
  preparazione: "pro", riepilogo: "pro", noteIndicizzate: "pro", pianoLavoro: "pro",
  modelli: "pro", sincroCalendario: "pro", regoleRicorrenti: "pro", abbandono: "pro",
  listaAttesa: "pro", promozioni: "pro", confronto: "pro", export: "pro",
  telemetria: "ultra", accademia: "ultra",
};

const ARGOMENTI_NOTA = ["Frenata", "Traiettorie", "Gestione gomme", "Race craft", "Setup", "Qualifica", "Passo gara"];

const MODELLI_NOTA = [
  { id: "mn1", titolo: "Trail braking — impostazione", argomento: "Frenata",
    testo: "Rilascio del freno troppo netto in ingresso: prova a tenere 15-20 bar fino al punto di corda, poi rilascia progressivo. Riferimento visivo: cartello dei 100 m, non il cordolo." },
  { id: "mn2", titolo: "Degrado nel terzo stint", argomento: "Gestione gomme",
    testo: "Pressioni sopra range dopo 8 giri: parti 0.2 psi più basso a freddo e alleggerisci il primo giro dopo l'uscita dai box. Controlla le temperature interne sul settore 2." },
  { id: "mn3", titolo: "Difesa pulita in staccata", argomento: "Race craft",
    testo: "Scegli la traiettoria un giro prima, non in staccata. Una sola mossa difensiva, poi torna sulla linea: cambiare due volte è la causa più frequente di contatto." },
  { id: "mn4", titolo: "Giro di qualifica", argomento: "Qualifica",
    testo: "Out lap: due giri di preparazione gomme, non uno. Nel giro buono non cercare il tempo nel primo settore: si perde in uscita dall'ultima curva, dove il gas va aperto prima." },
];

/* ---- allievi del coach ----------------------------------------------------
   a1 è L. Moretti, cioè LO STESSO pilota della demo lato allievo: ore residue,
   prenotazioni, chat e compiti di questo allievo non sono un doppione, sono la
   stessa identica sorgente di stato (vedi le props che AreaCoach riceve). */
const ALLIEVI_COACH = [
  {
    id: "a1", nome: "L. Moretti", pilotaDemo: true, ir: PILOTA_DEMO.ir, licenza: PILOTA_DEMO.licenza,
    auto: "Ferrari 296 GT3", categoria: "GT3 · coperte", obiettivo: "Trail braking e giro di qualifica",
    lingua: "Italiano", fuso: "Europe/Rome", orari: "Feriali sera",
    dal: "2026-08-02", ultimaSessione: "2026-08-30", sessioni: 4, oreResidueMock: 6,
    curva: [1720, 1735, 1712, 1744, 1768, 1802, 1826, 1842], curvaStart: 3,
    note: [
      { id: "na1", data: "2026-08-30", argomento: "Frenata", circuito: "Monza", testo: "Prima variante: frena ancora dritta, rilascio troppo netto. Il tempo perso è tutto lì." },
      { id: "na2", data: "2026-08-30", argomento: "Traiettorie", circuito: "Monza", testo: "Lesmo 1: entra lunga per compensare il sottosterzo invece di anticipare il rilascio." },
      { id: "na3", data: "2026-08-23", argomento: "Gestione gomme", circuito: "Spa", testo: "Terzo stint: pressioni sopra range dopo otto giri. Partire 0.2 più bassi a freddo." },
      { id: "na4", data: "2026-08-16", argomento: "Race craft", circuito: "Spa", testo: "Difesa a Les Combes: sceglie la traiettoria in staccata, troppo tardi. Deciderla un giro prima." },
      { id: "na5", data: "2026-08-09", argomento: "Qualifica", circuito: "Monza", testo: "Giro secco: due decimi persi in uscita di Parabolica, apre il gas troppo tardi." },
    ],
    piano: {
      obiettivo: "Passare stabilmente sopra i 2.000 iR entro fine stagione",
      scadenza: "2026-10-31",
      tappe: [
        { id: "t1", testo: "Frenata pulita a Monza senza bloccaggi in prima variante", fatta: true },
        { id: "t2", testo: "Giro di qualifica sotto 1:47.5 a Monza", fatta: false },
        { id: "t3", testo: "Tre gare consecutive chiuse senza incidenti", fatta: false },
      ],
    },
  },
  {
    id: "a2", nome: "S. Danieli", ir: 2410, licenza: "A 4.12", auto: "Porsche 911 GT3 R (992)",
    categoria: "GT3 · coperte", obiettivo: "Passo gara costante sulla distanza",
    lingua: "Italiano", fuso: "Europe/Rome", orari: "Feriali sera",
    dal: "2026-06-14", ultimaSessione: "2026-08-26", sessioni: 9, oreResidueMock: 3,
    curva: [2180, 2210, 2264, 2240, 2302, 2350, 2388, 2410], curvaStart: 2,
    note: [
      { id: "nb1", data: "2026-08-26", argomento: "Passo gara", circuito: "Spa", testo: "Buon ritmo nei primi cinque giri, poi perde sei decimi al giro: gestione gomme, non guida." },
      { id: "nb2", data: "2026-08-12", argomento: "Gestione gomme", circuito: "Spa", testo: "Eau Rouge in pieno anche a gomme finite: va bene finché la pressione resta in range, non dopo." },
      { id: "nb3", data: "2026-07-29", argomento: "Setup", circuito: "Monza", testo: "Ala posteriore troppo carica per Monza: prova due click in meno e riferisci in staccata." },
    ],
    piano: {
      obiettivo: "Chiudere una gara di 60 minuti perdendo meno di 3 decimi al giro",
      scadenza: "2026-09-30",
      tappe: [
        { id: "t1", testo: "Stint da 20 giri con delta sotto mezzo secondo", fatta: true },
        { id: "t2", testo: "Gestione pressioni a Spa con temperatura sopra 25°", fatta: false },
      ],
    },
  },
  {
    id: "a3", nome: "F. Curci", ir: 1180, licenza: "B 3.40", auto: "Lamborghini Huracán GT3 EVO",
    categoria: "GT3 · coperte", obiettivo: "Chiudere le gare senza incidenti",
    lingua: "Italiano", fuso: "Europe/Rome", orari: "Weekend giorno",
    dal: "2026-05-03", ultimaSessione: "2026-08-09", sessioni: 6, oreResidueMock: 1,
    curva: [1020, 1064, 1042, 1098, 1130, 1158, 1174, 1180], curvaStart: 1,
    note: [
      { id: "nc1", data: "2026-08-09", argomento: "Race craft", circuito: "Imola", testo: "Primo giro: entra nel gruppo senza margine. Meglio perdere due posizioni e restare in gara." },
      { id: "nc2", data: "2026-07-19", argomento: "Traiettorie", circuito: "Imola", testo: "Acque Minerali: taglia il cordolo interno, la macchina rimbalza e perde il posteriore in uscita." },
    ],
    piano: {
      obiettivo: "Tre gare consecutive senza incidenti",
      scadenza: "2026-09-15",
      tappe: [{ id: "t1", testo: "Primo giro conservativo, obiettivo arrivare al traguardo", fatta: false }],
    },
  },
  {
    id: "a4", nome: "A. Rinaldi", ir: 2680, licenza: "A 3.95", auto: "BMW M4 GT3 EVO",
    categoria: "GT3 · coperte", obiettivo: "Giro secco e qualifica",
    lingua: "Italiano", fuso: "Europe/London", orari: "Feriali sera",
    dal: "2026-07-05", ultimaSessione: "2026-08-28", sessioni: 5, oreResidueMock: 5,
    curva: [2480, 2512, 2496, 2548, 2590, 2624, 2662, 2680], curvaStart: 2,
    note: [
      { id: "nd1", data: "2026-08-28", argomento: "Qualifica", circuito: "Silverstone", testo: "Copse: perde il giro cercando il decimo dove non c'è. Il tempo sta a Stowe, in frenata." },
      { id: "nd2", data: "2026-08-14", argomento: "Frenata", circuito: "Silverstone", testo: "Stowe: frena 15 metri prima del necessario, poi riaccelera a metà curva. Ritardare in due passaggi." },
    ],
    piano: {
      obiettivo: "Entrare nella top 5 in qualifica nella propria split",
      scadenza: "2026-10-15",
      tappe: [{ id: "t1", testo: "Giro di riferimento a Silverstone entro 0.4 dal record personale", fatta: true }],
    },
  },
  {
    id: "a5", nome: "M. Loprete", ir: 990, licenza: "C 2.80", auto: "Ferrari 296 GT3",
    categoria: "GT3 · coperte", obiettivo: "Fondamentali e riferimenti",
    lingua: "Italiano", fuso: "Europe/Rome", orari: "Weekend sera",
    dal: "2026-03-11", ultimaSessione: "2026-07-15", sessioni: 8, oreResidueMock: 0,
    curva: [820, 856, 878, 902, 936, 958, 974, 990], curvaStart: 1,
    note: [
      { id: "ne1", data: "2026-07-15", argomento: "Traiettorie", circuito: "Watkins Glen", testo: "Esse: guarda il cordolo invece dell'uscita. Sposta lo sguardo avanti di due riferimenti." },
    ],
    piano: { obiettivo: "Passare la licenza B", scadenza: "2026-08-31", tappe: [{ id: "t1", testo: "Quattro gare consecutive con SR in crescita", fatta: true }] },
  },
];

// sessioni future degli allievi diversi dal pilota della demo (per a1 le
// prenotazioni vere arrivano dallo stato dell'app, non da qui)
const SESSIONI_MOCK_COACH = [
  { id: "cs1", allievoId: "a2", data: "2026-09-06", orario: "21:00" },
  { id: "cs2", allievoId: "a4", data: "2026-09-07", orario: "20:00" },
  { id: "cs3", allievoId: "a2", data: "2026-09-13", orario: "21:00" },
];

// sessioni già svolte in attesa di riepilogo (il "da fare" della dashboard)
const SESSIONI_SENZA_RIEPILOGO = [
  { id: "sr1", allievoId: "a2", data: "2026-08-26", orario: "21:00" },
  { id: "sr2", allievoId: "a4", data: "2026-08-28", orario: "20:00" },
];

/* ---- compensi: una riga per sessione svolta, stato del pagamento ----------
   I totali della dashboard e dell'estratto sono CALCOLATI da qui, non scritti
   a mano da un'altra parte: due numeri diversi per la stessa cosa sono il
   primo modo per perdere la fiducia di chi legge. */
const COMPENSI_MOCK = anyOf([
  ["2026-03-14", "a5", 37.5, "liquidato"], ["2026-03-28", "a5", 37.5, "liquidato"],
  ["2026-04-11", "a5", 37.5, "liquidato"], ["2026-04-25", "a5", 37.5, "liquidato"],
  ["2026-05-09", "a3", 42.5, "liquidato"], ["2026-05-23", "a3", 42.5, "liquidato"],
  ["2026-06-06", "a3", 42.5, "liquidato"], ["2026-06-20", "a2", 40, "liquidato"],
  ["2026-06-27", "a2", 40, "liquidato"], ["2026-07-04", "a2", 40, "liquidato"],
  ["2026-07-11", "a4", 40, "liquidato"], ["2026-07-15", "a5", 37.5, "liquidato"],
  ["2026-07-18", "a4", 40, "liquidato"], ["2026-07-25", "a2", 40, "liquidato"],
  ["2026-08-09", "a3", 42.5, "liquidato"],
  ["2026-08-09", "a1", 42.5, "liquidato"], ["2026-08-14", "a4", 40, "in-liquidazione"],
  ["2026-08-16", "a1", 42.5, "in-liquidazione"], ["2026-08-23", "a1", 42.5, "in-liquidazione"],
  ["2026-08-26", "a2", 40, "maturato"], ["2026-08-28", "a4", 40, "maturato"],
  ["2026-08-30", "a1", 42.5, "maturato"],
]).map(([data, allievoId, lordo, stato], i) => ({ id: `k${i + 1}`, data, allievoId, lordo, stato }));

const STATO_COMPENSO = {
  maturato: "Maturato", "in-liquidazione": "In liquidazione", liquidato: "Liquidato",
};

const LISTA_ATTESA = [
  { id: "w1", nome: "G. Fabbri", ir: 1620, quando: "2026-08-28", nota: "Vuole lavorare sulla frenata. Disponibile feriali sera." },
  { id: "w2", nome: "R. Meli", ir: 2240, quando: "2026-08-25", nota: "Arriva da un altro coach, cerca continuità sul passo gara." },
];

/* ---- disponibilità del coach ----------------------------------------------
   Questa è la SORGENTE che alimenta il calendario di allocazione lato pilota
   (vedi slotApertoDaRegole e la prop `disponibilita` di CalendarioAllocazione):
   il coach la modifica qui, il pilota vede cambiare gli slot prenotabili. Non
   è una seconda copia della disponibilità, è l'unica. */
const DISPONIBILITA_COACH_INIZIALE = {
  regole: [
    { id: "r1", giorni: ["Mar", "Gio"], da: 21, a: 23, attiva: true },
    { id: "r2", giorni: ["Sab"], da: 15, a: 19, attiva: true },
    { id: "r3", giorni: ["Dom"], da: 18, a: 22, attiva: true },
  ],
  slotExtra: [],   // "2026-09-10@21" aperti a mano oltre alle regole
  slotBloccati: [], // "2026-09-10@21" chiusi a mano nonostante le regole
  stop: null,      // { da: "2026-09-20", a: "2026-09-30" } periodo di indisponibilità
};

const chiaveSlot = (giornoIso, ora) => `${giornoIso}@${ora}`;

// un solo punto di verità su "questo slot è prenotabile?", usato sia dalla
// vista coach sia dal calendario del pilota
function slotApertoDaRegole(disp, giornoJs, ora) {
  if (!disp) return false;
  const iso = dataIso(giornoJs);
  if (disp.stop && iso >= disp.stop.da && iso <= disp.stop.a) return false;
  const k = chiaveSlot(iso, ora);
  if (disp.slotBloccati.indexOf(k) !== -1) return false;
  if (disp.slotExtra.indexOf(k) !== -1) return true;
  const g = GIORNI_SETTIMANA[(giornoJs.getDay() + 6) % 7];
  return disp.regole.some((r) => r.attiva && r.giorni.indexOf(g) !== -1 && ora >= r.da && ora < r.a);
}

const eur = (n) => `${n.toLocaleString(locale(), { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
const nettoCoach = (lordo, piano) => lordo * (1 - COMMISSIONI_PIANO[piano]);
const settimaneDa = (iso) => Math.floor((Date.now() - new Date(iso + "T00:00:00").getTime()) / (7 * 864e5));

/* ---- etichette oneste ------------------------------------------------------
   TagAnteprima: la funzione si vede e si naviga, ma NON è operativa. Va messa
   ovunque ci sia un pezzo che oggi non funziona davvero — è il patto con i
   primi coach, e vale più di qualunque schermata in più.
   TagPiano: segno discreto di quale piano coprirebbe quella funzione. Non
   blocca niente: nella demo si prova tutto, altrimenti non si può giudicare. */
function TagAnteprima({ titolo = "" }) {
  return <span className="tagAnt" title={titolo || t("Funzione non ancora operativa: in questa demo è solo mostrata")}>{t("Anteprima")}</span>;
}

function TagPiano({ f }) {
  const p = PIANO_DI[f];
  if (!p || p === PIANO_COACH_DEMO) return null;
  return <span className="tagPiano" data-p={p} title={t("Funzione del piano {0} — nella demo è sbloccata", p === "pro" ? "Pro" : "Ultra")}>{p === "pro" ? t("Pro") : t("Ultra")}</span>;
}

// dato verificato (arriva da iRacing/CORDA) vs dichiarazione del coach: due
// cose diverse, e devono restare visibilmente diverse ovunque
function Fonte({ tipo }) {
  return tipo === "verificato"
    ? <span className="irTag ok">{t("Verificato")}</span>
    : <span className="irTag neutro">{t("Dichiarato")}</span>;
}

function VuotoEsplicito({ children }) {
  return <p className="nota" style={{ marginTop: 0 }}>{children}</p>;
}

/* ------------------------------ HOME (pilota e coach) ------------------------------
   Dopo l'accesso si parte da qui: in alto i numeri che contano oggi, sotto le
   sezioni dell'area, ognuna con una riga che dice a cosa serve. */
/* ------------------------------ GUIDA IN APP ------------------------------ */
/* Tre livelli: "Primi passi" nella Home (si spuntano da soli), un suggerimento
   in cima a ogni sezione le prime 3 volte, e il pannello "?" per ritrovare tutto.
   Lo stato sta nel profilo sul server: uguale su ogni dispositivo. */

const GuidaCtx = React.createContext(anyOf(null));
const VISITE_SUGGERIMENTO = 3;

const PASSI_GUIDA = {
  coach: {
    profilo: { titolo: "Completa il profilo", desc: "Presentazione e vetture: è la prima cosa che leggono i piloti.", vai: "profilo" },
    link: { titolo: "Indica dove fai le sessioni", desc: "Il link di Discord, Zoom o Google Meet che i piloti aprono all'ora della sessione.", vai: "profilo" },
    agenda: { titolo: "Apri l'agenda", desc: "Le ore della settimana in cui i piloti possono prenotarti.", vai: "agenda" },
    offerta: { titolo: "Crea un pacchetto di ore", desc: "Quante ore e a che prezzo: è quello che i piloti comprano.", vai: "offerte" },
    pagamenti: { titolo: "Attiva i pagamenti", desc: "Inserisci IBAN e dati di pagamento per ricevere i compensi.", vai: "compensi" },
    post: { titolo: "Pubblica il primo post", desc: "Un consiglio sulla pista della settimana: fa conoscere il tuo modo di lavorare.", vai: "pagina" },
  },
  pilota: {
    scheda: { titolo: "Compila la Scheda Pilota", desc: "Obiettivi, auto e orari: il coach la legge prima della prima sessione.", vai: "scheda" },
    pacchetto: { titolo: "Scegli un coach e compra un pacchetto", desc: "Confronta i coach dai risultati dei loro allievi, poi compra le ore dalla sua scheda.", vai: "cerca" },
    prenota: { titolo: "Prenota la prima sessione", desc: "Scegli uno slot libero nel calendario del coach.", vai: "percorso" },
    scrivi: { titolo: "Scrivi al tuo coach", desc: "Raccontagli cosa vuoi migliorare: la chat resta dentro CORDA.", vai: "percorso" },
    conferma: { titolo: "Conferma la sessione svolta", desc: "Dopo la sessione confermala: è così che il coach viene pagato.", vai: "percorso" },
  },
};

const SUGGERIMENTI = {
  p_cerca: "Qui trovi i coach. Ognuno mostra quanto sono cresciuti i suoi allievi su iRacing: scegli chi fa crescere piloti come te, poi compra un pacchetto di ore dalla sua scheda.",
  p_percorso: "Le tue ore e le sessioni con ogni coach. Puoi spostare o cancellare gratis fino a {0} ore prima; dopo la sessione confermala qui, così il coach viene pagato.",
  p_materiali: "Setup, giri, replay e telemetria che i tuoi coach condividono con te. Tocca Scarica per salvarli sul dispositivo.",
  p_risultati: "Come cambiano iRating e risultati nel tempo, prima e dopo il lavoro con il coach.",
  p_scheda: "Racconta al coach chi sei: obiettivi, auto e quando puoi allenarti. La legge prima della prima sessione.",
  c_allievi: "Chi segui: ore rimaste, sessioni, note e compiti. Le note e i compiti li vede anche il pilota.",
  c_agenda: "Le ore in cui sei disponibile ogni settimana: i piloti prenotano solo lì. Puoi chiudere singoli slot o metterti in pausa per qualche giorno.",
  c_offerte: "I pacchetti di ore che vendi. Se cambi un prezzo, chi ha già comprato resta alle condizioni di allora. La commissione di CORDA scende con le ore fatte con lo stesso allievo.",
  c_profilo: "La tua scheda pubblica. Il link di Discord, Zoom o Meet è dove i piloti ti trovano all'ora della sessione.",
  c_pagina: "Consigli della settimana, onboard e immagini. I post per tutti fanno da vetrina ai nuovi piloti; quelli solo per allievi premiano chi lavora con te.",
  p_telemetria: "Le tue sessioni di iRacing divise in giri, con tempi e condizioni della pista. Arrivano da sole dall'app CORDA Telemetria sul tuo PC; il tuo coach le vede.",
  c_telemetria: "Le sessioni dei tuoi allievi, giro per giro. Collega l'app anche tu: il tuo giro migliore su ogni pista e auto diventa il riferimento per il confronto.",
  c_file: "Setup, giri, replay e telemetria per i tuoi allievi, anche per uno solo. Massimo 500 MB per file e 5 GB in tutto; per più file insieme usa uno .zip.",
  c_messaggi: "Le conversazioni con i tuoi allievi. Tieni accordi e pagamenti dentro CORDA: è ciò che ti tutela in caso di contestazione.",
  c_compensi: "Quanto hai maturato. Una sessione ti viene pagata quando il pilota la conferma, o da sola dopo qualche giorno senza segnalazioni.",
  c_risultati: "I progressi dei tuoi allievi su iRacing: è il numero che i piloti guardano per scegliere un coach.",
};

function useGuida(attiva) {
  const [g, setG] = useState(anyOf(null)); // { stato, passi }
  const inVolo = useRef(Promise.resolve());
  const ricarica = () => { if (attiva) api("GET", "/api/io/guida").then(setG).catch(() => {}); };
  useEffect(() => { if (attiva) ricarica(); else setG(null); }, [attiva]);
  const salva = (muta) => setG((prec) => {
    if (!prec) return prec;
    const stato = muta(JSON.parse(JSON.stringify(prec.stato)));
    // i salvataggi partono in fila, l'ultimo vince
    inVolo.current = inVolo.current.then(() => api("PUT", "/api/io/guida", { corpo: stato }).then((r) => setG((x) => (x ? { ...x, passi: r.passi } : x))).catch(() => {}));
    return { ...prec, stato };
  });
  const visitate = useRef(new Set());
  return g && {
    ...g, ricarica,
    nascondi: (area, v = true) => salva((s) => ({ ...s, nascosta: { ...s.nascosta, [area]: v } })),
    visita: (k) => { if (visitate.current.has(k)) return; visitate.current.add(k);
      salva((s) => ({ ...s, visite: { ...s.visite, [k]: Math.min(1000, (s.visite[k] || 0) + 1) } })); },
    capito: (k) => salva((s) => ({ ...s, capiti: [...new Set([...s.capiti, k])].slice(-60) })),
    ricomincia: () => { visitate.current = new Set(); salva(() => ({ nascosta: {}, visite: {}, capiti: [] })); },
  };
}

function PrimiPassi({ area, vai }) {
  const g = React.useContext(GuidaCtx);
  useEffect(() => { g?.ricarica(); }, []);
  if (!g || g.stato.nascosta[area]) return null;
  const passi = g.passi[area] || [];
  if (!passi.length) return null;
  const fatti = passi.filter((p) => p.fatto).length;
  const tutti = fatti === passi.length;
  const prossimo = passi.find((p) => !p.fatto);
  return (
    <section className="primiPassi" aria-labelledby="ppTit">
      <div className="ppTesta">
        <h2 id="ppTit">{tutti ? t("Tutto pronto!") : t("Primi passi")}</h2>
        <span className="mn">{t("{0} di {1}", fatti, passi.length)}</span>
      </div>
      <BarraProgresso valore={fatti / passi.length} etichetta={t("Primi passi completati")} />
      {tutti ? (
        <p className="nota">{area === "coach" ? t("Il tuo profilo è completo: i piloti possono trovarti, prenotarti e pagarti.") : t("Hai fatto il primo giro completo. Da qui in avanti la Home ti mostra solo quello che serve.")}</p>
      ) : (
        <ol className="ppLista">
          {passi.map((p, i) => {
            const d = PASSI_GUIDA[area][p.k];
            if (!d) return null;
            return (
              <li key={p.k} data-fatto={p.fatto ? "1" : "0"} data-prossimo={prossimo === p ? "1" : "0"}>
                <span className="ppNum" aria-hidden="true">{p.fatto ? "✓" : i + 1}</span>
                <span className="ppTesto"><b>{t(d.titolo)}</b>{!p.fatto && <span>{t(d.desc)}</span>}
                  <span className="sr">{p.fatto ? t("fatto") : t("da fare")}</span></span>
                {!p.fatto && <button className={`b ${prossimo === p ? "b-blu" : "b-ghost"}`} onClick={() => vai(d.vai)}>{t("Vai")}</button>}
              </li>
            );
          })}
        </ol>
      )}
      <button className="linkBtn" onClick={() => g.nascondi(area)}>{tutti ? t("Chiudi") : t("Nascondi la guida")}</button>
    </section>
  );
}

/* Suggerimento in cima alla sezione: le prime volte, finché non si chiude. */
function Suggerimento({ sezione }) {
  const g = React.useContext(GuidaCtx);
  useEffect(() => { if (g && SUGGERIMENTI[sezione]) g.visita(sezione); }, [sezione, !!g]);
  if (!g || !SUGGERIMENTI[sezione] || g.stato.nascosta.suggerimenti || g.stato.capiti.includes(sezione)) return null;
  if ((g.stato.visite[sezione] || 0) > VISITE_SUGGERIMENTO) return null;
  return (
    <div className="w">
      <div className="suggerimento" role="note">
        <p><b>{t("Come funziona")}</b>{" "}{t(SUGGERIMENTI[sezione], FINESTRA_CANCELLAZIONE_ORE)}</p>
        <div className="suggAzioni">
          <button className="b b-ghost" onClick={() => g.capito(sezione)}>{t("Ho capito")}</button>
          <button className="linkBtn" onClick={() => g.nascondi("suggerimenti")}>{t("Non mostrare più suggerimenti")}</button>
        </div>
      </div>
    </div>
  );
}

function PannelloGuida({ area, chiudi, vai }) {
  const g = React.useContext(GuidaCtx);
  const [fatto, setFatto] = useState("");
  const DOMANDE = area === "coach" ? [
    [t("Quando vengo pagato?"), t("Una sessione ti viene riconosciuta quando il pilota la conferma, o da sola dopo qualche giorno senza segnalazioni. Il trasferimento sul tuo conto parte entro pochi giorni lavorativi.")],
    [t("Quanto trattiene CORDA?"), COMMISSIONE_SCAGLIONI.length > 1 ? t("La commissione scende con le ore fatte con lo stesso allievo: {0}.", testoScaglioni()) : t("Una commissione su ogni ora svolta, indicata nella sezione Offerte.")],
    [t("Posso cambiare i prezzi?"), t("Sì, quando vuoi. Chi ha già comprato un pacchetto resta alle condizioni di allora.")],
    [t("E se un pilota non si presenta?"), t("La sessione si conferma da sola dopo qualche giorno e il compenso ti spetta. Se il pilota contesta, decide CORDA guardando i fatti.")],
    [t("Come elimino il mio account?"), t("Da Profilo, in fondo: Elimina account. Prima devono essere chiuse le sessioni, ricevuti i compensi e usate o rimborsate le ore dei tuoi allievi: il sito ti dice cosa manca.")],
  ] : [
    [t("Come funzionano le ore?"), t("Compri un pacchetto da un coach: le ore restano nel tuo portafoglio con lui e le usi prenotando dal suo calendario.")],
    [t("Posso cancellare o spostare una sessione?"), t("Sì, gratis fino a {0} ore prima: l'ora torna nel portafoglio. Più tardi, l'ora viene usata.", FINESTRA_CANCELLAZIONE_ORE)],
    [t("E se il coach non si presenta?"), t("Segnalalo dalla sessione: se il coach non contesta, l'ora ti torna; altrimenti decide CORDA.")],
    [t("Posso avere un rimborso?"), t("Le ore non usate si possono rimborsare dal tuo percorso. Prima di confermare ti mostriamo l'importo esatto.")],
    [t("Come elimino il mio account?"), t("Da Scheda Pilota, in fondo: Elimina account. Prima devono essere chiuse le sessioni e rimborsate le ore non usate: il sito ti dice cosa manca.")],
  ];
  return (
    <div className="w colonna">
      <button className="indietro" onClick={chiudi}>{t("← Torna indietro")}</button>
      <div className="paginaTesta"><h1 className="paginaTitolo">{t("Guida")}</h1><span className="paginaConta">{t("Come si usa CORDA")}</span></div>
      {fatto && <div className="notaBox" role="status"><p>{fatto}</p></div>}
      {g && (
        <div className="blocco">
          <div className="riga"><span>{t("Primi passi nella Home")}</span>
            {g.stato.nascosta[area]
              ? <button className="b b-ghost" onClick={() => { g.nascondi(area, false); setFatto(t("Primi passi di nuovo visibili nella Home.")); }}>{t("Mostra")}</button>
              : <button className="b b-ghost" onClick={() => vai("home")}>{t("Vai alla Home")}</button>}
          </div>
          <div className="riga"><span>{t("Suggerimenti nelle sezioni")}</span>
            <button className="b b-ghost" onClick={() => { g.ricomincia(); setFatto(t("Fatto: rivedrai la guida dall'inizio.")); }}>{t("Rivedi dall'inizio")}</button>
          </div>
        </div>
      )}
      <div className="stit"><span>{t("Domande frequenti")}</span></div>
      <div className="blocco" style={{ marginBottom: 40 }}>
        {DOMANDE.map(([d, r]) => (
          <details key={d} className="faq"><summary>{d}</summary><p>{r}</p></details>
        ))}
      </div>
    </div>
  );
}

function HomeNumeri({ voci }) {
  return (
    <div className="homeNumeri">
      {voci.map((v) => (
        <button key={v.k} className="homeNum" data-tono={v.tono || ""} onClick={v.vai} disabled={!v.vai}>
          <span className="homeNumEt">{v.etichetta}</span>
          <b className="homeNumVal">{v.valore}</b>
          {v.nota && <span className="homeNumNota">{v.nota}</span>}
        </button>
      ))}
    </div>
  );
}

function HomeCartelle({ voci }) {
  return (
    <>
      <div className="stit"><span>{t("Le tue sezioni")}</span></div>
      <div className="homeGriglia">
        {voci.map((v) => (
          <button key={v.k} className="homeCartella" onClick={v.vai}>
            <span className="homeCartTit">{v.titolo}{v.conta != null && <span className="homeCartConta">{tr(v.conta)}</span>}</span>
            <span className="homeCartDesc">{v.desc}</span>
            <span className="homeCartVai" aria-hidden="true">→</span>
          </button>
        ))}
      </div>
    </>
  );
}

const momentoDi = (p) => (p.inizioIso ? new Date(p.inizioIso).getTime() : new Date(`${p.data}T${p.orario || "00:00"}:00`).getTime());

function HomePilota({ nome, walletPerCoach, prenotazioni, note, vai }) {
  const oreTot = Object.values(walletPerCoach).reduce((x, w) => x + (anyOf(w).disponibili || 0), 0);
  const future = prenotazioni.filter((p) => p.stato === "allocata").sort((a, b) => momentoDi(a) - momentoDi(b));
  const prossima = future[0];
  const daConfermare = prenotazioni.filter((p) => p.stato === "da_confermare").length;
  const compiti = note.filter((n) => n.tipo === "compito" && !n.fatto).length;
  const nomeCoach = (p) => p.coachNome || (COACHES.find((c) => c.id === p.coachId) || {}).nome || "";
  const nuovo = oreTot === 0 && prenotazioni.length === 0;

  return (
    <div className="w">
      <div className="paginaTesta">
        <h1 className="paginaTitolo">{nome ? t("Ciao {0}", nome) : t("Home")}</h1>
        <span className="paginaConta">{t("Il punto della situazione")}</span>
      </div>

      {daConfermare > 0 && (
        <div className="notaBox ambra" style={{ marginBottom: 14 }}>
          <p><b>{t("{0} sessioni da confermare.", daConfermare)}</b>{" "}{t("Conferma che si sono svolte, oppure segnala un problema.")}</p>
          <button className="b b-ghost" style={{ marginTop: 8 }} onClick={() => vai("percorso")}>{t("Vai alle sessioni")}</button>
        </div>
      )}
      {nuovo && (
        <div className="notaBox" style={{ marginBottom: 14 }}>
          <p><b>{t("Inizia da qui.")}</b>{" "}{t("Scegli un coach, compra un pacchetto di ore e prenota la prima sessione dal suo calendario.")}</p>
          <button className="b b-blu" style={{ marginTop: 8 }} onClick={() => vai("cerca")}>{t("Cerca un coach")}</button>
        </div>
      )}

      {modoLive && <PrimiPassi area="pilota" vai={vai} />}

      <HomeNumeri voci={[
        { k: "ore", etichetta: t("Ore disponibili"), valore: tr(oreTot), nota: oreTot === 0 ? t("compra un pacchetto") : t("da prenotare"), vai: () => vai(oreTot === 0 ? "cerca" : "percorso") },
        { k: "prossima", etichetta: t("Prossima sessione"), valore: prossima ? `${tr(fmtData(prossima.data))} · ${prossima.orario}` : "—",
          nota: prossima ? t("con {0}", nomeCoach(prossima)) : t("nessuna in programma"), vai: () => vai("percorso") },
        { k: "conferma", etichetta: t("Da confermare"), valore: tr(daConfermare), tono: daConfermare > 0 ? "ambra" : "", vai: () => vai("percorso") },
        { k: "compiti", etichetta: t("Compiti aperti"), valore: tr(compiti), nota: t("assegnati dal coach"), vai: () => vai("percorso") },
      ]} />

      <HomeCartelle voci={[
        { k: "cerca", titolo: t("Cerca coach"), desc: t("Trova il coach giusto per il tuo livello, le tue vetture e le tue gare."), vai: () => vai("cerca") },
        { k: "percorso", titolo: t("Il mio percorso"), desc: t("Sessioni, ore, note e compiti del coach, messaggi."), conta: future.length || null, vai: () => vai("percorso") },
        ...(modoLive ? [{ k: "materiali", titolo: t("Materiali"), desc: t("Setup, giri, replay e telemetria che i tuoi coach condividono con te."), vai: () => vai("materiali") }] : []),
        ...(STAT_ALLIEVI ? [{ k: "risultati", titolo: t("I miei risultati"), desc: t("Come stanno andando iRating e gare nel tempo."), vai: () => vai("risultati") }] : []),
        { k: "scheda", titolo: t("Scheda Pilota"), desc: t("Il tuo profilo: obiettivi, disponibilità, postazione."), vai: () => vai("scheda") },
      ]} />
      <div style={{ height: 40 }} />
    </div>
  );
}

const cartelleCoach = (vai, conta: any = {}) => [
  { k: "allievi", titolo: t("Allievi"), desc: t("Chi segui, ore residue, note e compiti di ognuno."), conta: conta.allievi, vai: () => vai("allievi") },
  { k: "agenda", titolo: t("Agenda"), desc: t("Le ore in cui gli allievi possono prenotarti."), vai: () => vai("agenda") },
  { k: "offerte", titolo: t("Offerte"), desc: t("I pacchetti di ore che vendi e i loro prezzi."), vai: () => vai("offerte") },
  { k: "profilo", titolo: t("Profilo"), desc: t("La tua pagina pubblica: presentazione, vetture, lingue."), vai: () => vai("profilo") },
  ...(modoLive ? [
    { k: "pagina", titolo: t("Questa settimana"), desc: t("Consigli della settimana, onboard e immagini: per tutti o solo per gli allievi."), vai: () => vai("pagina") },
    { k: "file", titolo: t("File"), desc: t("Setup, giri, replay e telemetria da condividere con gli allievi."), vai: () => vai("file") },
  ] : []),
  { k: "messaggi", titolo: t("Messaggi"), desc: t("Le conversazioni con i tuoi allievi."), vai: () => vai("messaggi") },
  { k: "compensi", titolo: t("Compensi"), desc: t("Quanto hai maturato, i trasferimenti e i tuoi dati di pagamento."), vai: () => vai("compensi") },
  { k: "risultati", titolo: t("Risultati"), desc: t("I progressi dei tuoi allievi."), vai: () => vai("risultati") },
  { k: "piani", titolo: t("Piani"), desc: t("Il tuo piano CORDA e la commissione."), vai: () => vai("piani") },
];

/* ------------------------------ AREA COACH: shell ------------------------------ */

function AreaCoach({
  vista, setVista, note, setNote, prenotazioni, chatMessaggi, aggiornaMessaggi,
  walletPerCoach, disponibilita, setDisponibilita, apriStanza,
}) {
  const coach = anyOf(COACHES.find((c) => c.id === COACH_DEMO_ID));

  // stato locale dell'area coach: tutto ciò che non è già condiviso col lato
  // pilota vive qui (le cose condivise arrivano per props e NON vengono
  // duplicate: ore residue, prenotazioni, chat e compiti del pilota demo)
  const [allievoId, setAllievoId] = useState("");
  const [preparazione, setPreparazione] = useState(anyOf(null)); // sessione in preparazione
  const [riepilogo, setRiepilogo] = useState(anyOf(null)); // sessione da riepilogare
  const [noteAllievi, setNoteAllievi] = useState(() => {
    const m = anyOf({});
    ALLIEVI_COACH.forEach((a) => { m[a.id] = a.note; });
    return m;
  });
  const [piani, setPiani] = useState(() => {
    const m = anyOf({});
    ALLIEVI_COACH.forEach((a) => { m[a.id] = a.piano; });
    return m;
  });
  const [compitiAltri, setCompitiAltri] = useState(anyOf({})); // compiti degli allievi diversi dal pilota demo
  const [riepiloghi, setRiepiloghi] = useState(anyOf({})); // { [sessioneId]: { fatto, migliorare, compito } }
  const [obiettiviSessione, setObiettiviSessione] = useState(anyOf({})); // { [sessioneId]: testo }
  const [profilo, setProfilo] = useState({
    nome: coach.nome, numero: coach.numero, foto: anyOf(coach.foto), banda: "", bio: tr(coach.bio), auto: coach.auto.join(", "),
    lingue: t("Italiano, Inglese"), fuso: coach.fuso, fasciaDichiarata: coach.fasciaDichiarata,
  });
  const [offerte, setOfferte] = useState(() =>
    coach.offerte.map((o, i) => ({
      id: `o${i + 1}`, nome: [t("Pacchetto prova"), t("Pacchetto stagione"), t("Percorso completo")][i] || t("Pacchetto {0} ore", o.ore),
      ore: o.ore, prezzo: o.prezzo, attiva: true,
    })));
  const [promo, setPromo] = useState(anyOf(null)); // { tipo, valore, fino, allievoId }

  // cambiare scheda in alto deve uscire da scheda allievo / preparazione /
  // riepilogo: senza questo, la vista di dettaglio resta aperta e i tab
  // sembrano non rispondere (il tab cambia davvero, ma non si vede)
  useEffect(() => { setAllievoId(""); setPreparazione(null); setRiepilogo(null); }, [vista]);

  const allieviAttivi = ALLIEVI_COACH.filter((a) => settimaneDa(a.ultimaSessione) < 8);

  // ore residue: per il pilota della demo è LO STESSO portafoglio del lato
  // pilota (nessun doppione), per gli altri il mock
  const oreDi = (a) => (a.pilotaDemo ? (walletPerCoach[COACH_DEMO_ID] || { disponibili: 0 }).disponibili : a.oreResidueMock);

  // compiti: per il pilota della demo sono le note dell'app (le stesse che
  // lui vede e spunta nel suo percorso), per gli altri stato locale
  const compitiDi = (a) => (a.pilotaDemo
    ? note.filter((n) => n.coachId === COACH_DEMO_ID && n.tipo === "compito")
    : (compitiAltri[a.id] || []));

  const assegnaCompito = (a, testo, pista) => {
    const nuovo = {
      id: `cp-${Date.now()}`, coachId: COACH_DEMO_ID, data: dataIso(new Date()),
      pista: pista || null, origine: "coach", tipo: "compito", testo, fatto: false,
    };
    if (a.pilotaDemo) setNote((prev) => [nuovo, ...prev]);
    else setCompitiAltri((prev) => ({ ...prev, [a.id]: [nuovo, ...(prev[a.id] || [])] }));
  };

  const aggiungiNota = (a, nota) =>
    setNoteAllievi((prev) => ({ ...prev, [a.id]: [{ ...nota, id: `n-${Date.now()}` }, ...(prev[a.id] || [])] }));

  // prossime sessioni: quelle del pilota demo sono le prenotazioni VERE
  // dell'app (se lui cancella, spariscono anche qui), le altre sono mock
  const prossime = anyOf([]);
  prenotazioni
    .filter((p) => p.coachId === COACH_DEMO_ID && p.stato === "allocata")
    .forEach((p) => prossime.push({ id: p.id, allievoId: "a1", data: p.data, orario: p.orario, reale: true }));
  SESSIONI_MOCK_COACH.forEach((s) => prossime.push({ ...s, reale: false }));
  prossime.sort((x, y) => (x.data + x.orario < y.data + y.orario ? -1 : 1));

  const senzaRiepilogo = SESSIONI_SENZA_RIEPILOGO.filter((s) => !riepiloghi[s.id]);
  const compitiNonVerificati = ALLIEVI_COACH.reduce((n, a) => n + compitiDi(a).filter((c) => !c.fatto).length, 0);
  const aRischio = ALLIEVI_COACH.filter((a) => settimaneDa(a.ultimaSessione) >= SETTIMANE_RISCHIO_ABBANDONO && settimaneDa(a.ultimaSessione) < 12);

  const compensiAnno = COMPENSI_MOCK.filter((k) => k.data.slice(0, 4) === ANNO_DEMO);
  const totaleAnno = compensiAnno.reduce((s, k) => s + k.lordo, 0);
  const nettoAnno = nettoCoach(totaleAnno, PIANO_COACH_DEMO);
  const meseCorrente = MESE_DEMO;
  const maturatoMese = compensiAnno.filter((k) => k.data.slice(0, 7) === meseCorrente).reduce((s, k) => s + k.lordo, 0);
  const inAttesa = compensiAnno.filter((k) => k.stato !== "liquidato").reduce((s, k) => s + k.lordo, 0);
  // quota del mese in corso ANCORA da liquidare: "maturato nel mese" comprende
  // anche sessioni gia' pagate, quindi non e' un sottoinsieme di "in attesa" —
  // due numeri che si contraddicono in pagina valgono meno di nessun numero
  const inAttesaMese = compensiAnno
    .filter((k) => k.data.slice(0, 7) === meseCorrente && k.stato !== "liquidato")
    .reduce((s, k) => s + k.lordo, 0);

  const allievo = ALLIEVI_COACH.find((a) => a.id === allievoId);
  const nomeAllievo = (id) => (ALLIEVI_COACH.find((a) => a.id === id) || { nome: "—" }).nome;

  const comune = {
    coach, allievi: ALLIEVI_COACH, allieviAttivi, oreDi, compitiDi, assegnaCompito, aggiungiNota,
    noteAllievi, piani, setPiani, prossime, senzaRiepilogo, riepiloghi, setRiepiloghi,
    obiettiviSessione, setObiettiviSessione, aRischio, nomeAllievo, apriAllievo: setAllievoId,
    setPreparazione, setRiepilogo, apriStanza, compensiAnno, totaleAnno, nettoAnno, maturatoMese,
    inAttesa, inAttesaMese, compitiNonVerificati, note, setNote,
  };

  if (preparazione)
    return <CoachPreparazione s={preparazione} {...comune} chiudi={() => setPreparazione(null)} />;
  if (riepilogo)
    return <CoachRiepilogo s={riepilogo} {...comune} chiudi={() => setRiepilogo(null)} />;
  if (allievo)
    return <CoachAllievo a={allievo} {...comune} chiudi={() => setAllievoId("")} />;

  const TITOLI_VISTA = { allievi: t("Allievi"), agenda: t("Agenda"), offerte: t("Offerte"), messaggi: t("Messaggi"),
    compensi: t("Compensi"), risultati: t("Risultati"), piani: t("Piani") };
  return (
    <>
      {TITOLI_VISTA[vista] && (
        <div className="w"><div className="paginaTesta" style={{ marginBottom: 0 }}><h1 className="paginaTitolo">{tr(TITOLI_VISTA[vista])}</h1></div></div>
      )}
      {vista === "oggi" && <CoachOggi {...comune} vai={(k) => { setVista(k); window.scrollTo(0, 0); }} />}
      {vista === "allievi" && <CoachAllievi {...comune} />}
      {vista === "agenda" && <CoachAgenda disponibilita={disponibilita} setDisponibilita={setDisponibilita} prossime={prossime} nomeAllievo={nomeAllievo} />}
      {vista === "offerte" && <CoachOfferte offerte={offerte} setOfferte={setOfferte} promo={promo} setPromo={setPromo} allievi={ALLIEVI_COACH} />}
      {vista === "profilo" && <CoachProfilo coach={coach} profilo={profilo} setProfilo={setProfilo} />}
      {vista === "messaggi" && <CoachMessaggi allievi={ALLIEVI_COACH} allieviAttivi={allieviAttivi} chatMessaggi={chatMessaggi} aggiornaMessaggi={aggiornaMessaggi} />}
      {vista === "compensi" && <CoachCompensi {...comune} />}
      {vista === "risultati" && <CoachRisultati {...comune} />}
      {vista === "piani" && <CoachPiani />}
    </>
  );
}

/* ------------------------- AREA COACH: modalità live -------------------------
   Con il backend collegato l'area coach legge e salva sul server. Agenda e
   offerte riusano le schermate della demo: si modifica in pagina e si salva
   con un bottone, che manda al server solo le differenze. Le parti che il
   server non gestisce ancora (messaggi di gruppo, risultati iRacing, piani)
   lo dicono apertamente invece di mostrare dati finti. */
/* le offerte sostituite da una versione nuova restano sul server (storico
   degli acquisti) ma non si mostrano più al coach */
const offerteDaServer = (righe) => {
  const sostituite = new Set(righe.map((x) => x.sostituisce).filter(Boolean));
  return righe.filter((x) => !sostituite.has(x.id)).map((x) => ({ id: x.id, nome: x.nome, ore: x.ore, prezzo: x.prezzo_cents / 100, attiva: x.attiva }));
};

/* ------------------------------ MATERIALI: archivio file e pagina della settimana ------------------------------ */
/* I file vanno direttamente all'archivio (R2) con un indirizzo firmato dal
   server; il server poi controlla che siano arrivati interi. */

const CARTELLE_FILE = [
  { k: "setup", nome: "Setup", desc: "File di setup (.sto, .json, .ini)" },
  { k: "giri", nome: "Giri", desc: "Giri di riferimento (.olap, .blap, .csv)" },
  { k: "replay", nome: "Replay", desc: "Replay (.rpy, .acreplay)" },
  { k: "telemetria", nome: "Telemetria", desc: "Telemetria (.ibt, .ld, .csv)" },
  { k: "documenti", nome: "Documenti", desc: "PDF, immagini, appunti" },
];
const nomeCartella = (k) => tr((CARTELLE_FILE.find((c) => c.k === k) || { nome: k }).nome);

function pesoFile(b) {
  const n = Number(b) || 0;
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toLocaleString(locale(), { maximumFractionDigits: 2 })} GB`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toLocaleString(locale(), { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(n / 1024)).toLocaleString(locale())} KB`;
}

function putConProgresso(url, file, tipo, onProg) {
  return new Promise((ok, ko) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("Content-Type", tipo);
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProg(e.loaded / e.total); };
    x.onload = () => (x.status >= 200 && x.status < 300 ? ok(null)
      : ko({ cosa: t("Il caricamento non è riuscito."), azione: t("Riprova tra poco; se il file è molto grande usa una connessione Wi-Fi.") }));
    x.onerror = () => ko({ cosa: t("Il caricamento si è interrotto."), azione: t("Controlla la connessione e riprova.") });
    x.send(file);
  });
}

/* prenota → carica → completa */
async function caricaFile(percorso, corpo, file, onProg) {
  const p = await api("POST", percorso, { corpo: { ...corpo, nome_file: file.name, dimensione: file.size } });
  await putConProgresso(p.url_caricamento, file, p.tipo, onProg);
  await api("POST", `/api/coach-area/file/${p.id}/completa`);
  return p.id;
}

/* scarica: il server dà un indirizzo valido pochi minuti */
async function scaricaDa(percorso) {
  const r = await api("GET", percorso);
  window.location.assign(r.url);
}

function BarraProgresso({ valore, etichetta }) {
  return (
    <div className="progresso" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(valore * 100)} aria-label={etichetta}>
      <span style={{ width: `${Math.round(valore * 100)}%` }} />
    </div>
  );
}

function VideoYoutube({ id, titolo }) {
  return (
    <div className="videoYt">
      <iframe src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`} title={titolo || "YouTube"} loading="lazy"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
    </div>
  );
}

/* Un post della pagina settimanale, come lo vede chi lo legge. */
function PostSettimana({ p, azioni = anyOf(null) }) {
  const [grande, setGrande] = useState(anyOf(null));
  return (
    <article className="post">
      <div className="postMeta">
        {p.settimana && <span className="chip">{p.settimana}</span>}
        {p.serie && <span className="chip">{p.serie}</span>}
        {p.pista && <span className="chip">{p.pista}</span>}
        <span className={`chip ${p.visibilita === "allievi" ? "chipRiservato" : ""}`}>{p.visibilita === "allievi" ? t("Solo allievi") : t("Pubblico")}</span>
        <span className="postData">{tr(fmtData(dataIso(new Date(p.creato_il))))}</span>
      </div>
      <h3 className="postTitolo">{p.titolo}</h3>
      {p.testo && <p className="postTesto">{p.testo}</p>}
      {p.immagini?.length > 0 && (
        <div className="postImmagini">
          {p.immagini.map((i) => i.url && (
            <button key={i.id} className="postImg" onClick={() => setGrande(i)} aria-label={t("Ingrandisci {0}", i.nome_file)}>
              <img src={i.url} alt={i.nome_file} loading="lazy" />
            </button>
          ))}
        </div>
      )}
      {p.video_yt && <VideoYoutube id={p.video_yt} titolo={p.titolo} />}
      {azioni}
      {grande && (
        <div className="imgGrande" role="dialog" aria-label={grande.nome_file} onClick={() => setGrande(null)}>
          <img src={grande.url} alt={grande.nome_file} />
          <button className="b b-ghost" onClick={() => setGrande(null)}>{t("Chiudi")}</button>
        </div>
      )}
    </article>
  );
}

/* Segnalazione di un contenuto inadatto (va all'amministratore). */
function Segnala({ postId = "", fileId = "" }) {
  const [aperto, setAperto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [stato, setStato] = useState(anyOf(null)); // null | "invio" | "fatto" | errore
  if (stato === "fatto") return <p className="nota">{t("Grazie: la segnalazione è arrivata a CORDA.")}</p>;
  if (!aperto) return <button className="linkBtn" onClick={() => setAperto(true)}>{t("Segnala un problema")}</button>;
  return (
    <div className="segnala">
      {stato && stato !== "invio" && <ErroreBox e={stato} onChiudi={() => setStato(null)} />}
      <div className="campo">
        <label htmlFor={`segn-${postId || fileId}`}>{t("Cosa c'è che non va?")}</label>
        <textarea id={`segn-${postId || fileId}`} value={motivo} maxLength={1000} onChange={(e) => setMotivo(e.target.value)} />
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        <button className="b b-rosso" disabled={stato === "invio" || motivo.trim().length < 3} onClick={async () => {
          setStato("invio");
          try { await api("POST", "/api/segnalazioni", { corpo: { ...(postId ? { post_id: postId } : { file_id: fileId }), motivo: motivo.trim() } }); setStato("fatto"); }
          catch (e) { setStato(e); }
        }}>{t("Invia segnalazione")}</button>
        <button className="b b-ghost" onClick={() => { setAperto(false); setStato(null); }}>{t("Annulla")}</button>
      </div>
    </div>
  );
}

/* Nella scheda del coach: la sua pagina della settimana. */
function PaginaCoachPubblica({ coachId, nome }) {
  const [d, setD] = useState(anyOf(null));
  const [errore, setErrore] = useState(anyOf(null));
  useEffect(() => {
    setD(null);
    api("GET", `/api/coach/${coachId}/post`).then(setD).catch(setErrore);
  }, [coachId]);
  if (errore) return <ErroreBox e={errore} onChiudi={() => setErrore(null)} />;
  if (!d) return null;
  return (
    <>
      <div className="stit"><span>{t("Questa settimana con {0}", nome)}</span><span>{tr(d.post.length)}</span></div>
      <div className="blocco">
        {d.post.length === 0 && <VuotoEsplicito>{t("Il coach non ha ancora pubblicato niente.")}</VuotoEsplicito>}
        {d.post.map((p) => <PostSettimana key={p.id} p={p} azioni={<Segnala postId={p.id} />} />)}
        {!d.allievo && <p className="nota">{t("Gli allievi di {0} vedono anche i contenuti riservati: setup, consigli e analisi della settimana.", nome)}</p>}
      </div>
    </>
  );
}

/* Coach: editor della pagina della settimana. */
function CoachPagina() {
  const stagione = stagioneInCorso();
  const vuoto = { id: "", titolo: "", testo: "", serieId: "", settimana: "", pista: "", video: "", visibilita: "pubblico", immagini: [] };
  const [posts, setPosts] = useState(anyOf(null));
  const [attivo, setAttivo] = useState(true);
  const [bozza, setBozza] = useState(anyOf(null));
  const [errore, setErrore] = useState(anyOf(null));
  const [esito, setEsito] = useState("");
  const [invio, setInvio] = useState(false);
  const [prog, setProg] = useState(anyOf(null)); // { nome, valore }
  const carica = async () => { const r = await api("GET", "/api/coach-area/post"); setPosts(r.post); setAttivo(r.archivio_attivo); return r.post; };
  useEffect(() => { carica().catch(setErrore); }, []);
  const prova = async (fn, msg = "") => {
    setErrore(null); setEsito(""); setInvio(true);
    try { await fn(); if (msg) setEsito(msg); } catch (e) { setErrore(e); } finally { setInvio(false); setProg(null); }
  };
  const serie = stagione.serie.find((s) => s.id === bozza?.serieId);
  const scegliSerie = (id) => {
    const s = stagione.serie.find((x) => x.id === id);
    if (!s) return setBozza({ ...bozza, serieId: "", settimana: "", pista: "" });
    const i = Math.max(0, settimanaInCorso(s));
    setBozza({ ...bozza, serieId: id, settimana: String(s.sett[i][0]), pista: s.sett[i][2] });
  };
  const scegliSettimana = (n) => {
    const w = serie?.sett.find((x) => String(x[0]) === n);
    setBozza({ ...bozza, settimana: n, pista: w ? w[2] : bozza.pista });
  };
  const apri = (p) => {
    if (!p) return setBozza({ ...vuoto });
    const s = stagione.serie.find((x) => x.nome === p.serie);
    setBozza({ id: p.id, titolo: p.titolo, testo: p.testo || "", serieId: s?.id || "", serieLibera: s ? "" : p.serie || "",
      settimana: (p.settimana || "").replace(/^\D+/, ""), pista: p.pista || "", video: p.video_yt ? `https://youtu.be/${p.video_yt}` : "",
      visibilita: p.visibilita, immagini: p.immagini || [] });
  };
  const salva = (nuoveImmagini) => prova(async () => {
    const corpo = { titolo: bozza.titolo.trim(), testo: bozza.testo, serie: serie?.nome || bozza.serieLibera || "", pista: bozza.pista.trim(),
      settimana: bozza.settimana ? t("Settimana {0}", bozza.settimana) : "", video: bozza.video.trim() || undefined, visibilita: bozza.visibilita };
    const p = bozza.id ? await api("PUT", `/api/coach-area/post/${bozza.id}`, { corpo }) : await api("POST", "/api/coach-area/post", { corpo });
    for (const f of nuoveImmagini || []) {
      setProg({ nome: f.name, valore: 0 });
      await caricaFile(`/api/coach-area/post/${p.id}/immagini`, {}, f, (v) => setProg({ nome: f.name, valore: v }));
    }
    const lista = await carica();
    if (nuoveImmagini?.length) apri(lista.find((x) => x.id === p.id)); else setBozza(null);
  }, bozza.id ? t("Post aggiornato.") : t("Post pubblicato."));
  const togliImmagine = (img) => prova(async () => {
    await api("DELETE", `/api/coach-area/file/${img.id}`);
    setBozza({ ...bozza, immagini: bozza.immagini.filter((i) => i.id !== img.id) });
    await carica();
  });
  const elimina = (p) => {
    if (!window.confirm(t("Eliminare \"{0}\"? Non si può annullare.", p.titolo))) return;
    prova(async () => { await api("DELETE", `/api/coach-area/post/${p.id}`); await carica(); setBozza(null); }, t("Post eliminato."));
  };

  const avvisi = (<>{errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}{esito && <div className="notaBox" role="status"><p>{esito}</p></div>}</>);
  if (!posts && !errore) return <Caricamento />;

  if (bozza) {
    const idVideo = bozza.video.trim();
    return (
      <div className="w colonna">
        <button className="indietro" onClick={() => setBozza(null)}>{t("← Torna a Questa settimana")}</button>
        <div className="paginaTesta"><h1 className="paginaTitolo">{bozza.id ? t("Modifica post") : t("Nuovo post")}</h1></div>
        {avvisi}
        <div className="blocco">
          <div className="campo"><label htmlFor="ptit">{t("Titolo")}</label>
            <input id="ptit" value={bozza.titolo} maxLength={120} placeholder={t("Es. Spa: dove si guadagna in curva 1")} onChange={(e) => setBozza({ ...bozza, titolo: e.target.value })} /></div>
          <div className="campo"><label htmlFor="pserie">{t("Serie ({0})", stagione.nome)}</label>
            <SelectSerie id="pserie" stagione={stagione} value={bozza.serieId} onChange={scegliSerie} vuota={t("Nessuna serie in particolare")} /></div>
          {serie && (
            <div className="campo"><label htmlFor="psett">{t("Settimana")}</label>
              <select id="psett" value={bozza.settimana} onChange={(e) => scegliSettimana(e.target.value)}>
                {serie.sett.map(([n, data, pista]) => <option key={n} value={String(n)}>{t("Settimana {0}", n)} · {tr(fmtData(data))} · {pista}</option>)}
              </select></div>
          )}
          <div className="campo"><label htmlFor="ppista">{t("Pista")}</label>
            <input id="ppista" value={bozza.pista} maxLength={120} onChange={(e) => setBozza({ ...bozza, pista: e.target.value })} /></div>
          <div className="campo"><label htmlFor="ptesto">{t("Testo")}</label>
            <textarea id="ptesto" rows={8} value={bozza.testo} maxLength={8000} placeholder={t("Punti di staccata, traiettorie, tempi di riferimento, errori da evitare…")}
                      onChange={(e) => setBozza({ ...bozza, testo: e.target.value })} /></div>
          <div className="campo"><label htmlFor="pvideo">{t("Video YouTube (facoltativo)")}</label>
            <input id="pvideo" inputMode="url" value={bozza.video} placeholder="https://youtu.be/…" onChange={(e) => setBozza({ ...bozza, video: e.target.value })} />
            <span className="nota" style={{ marginTop: 4 }}>{t("Carica l'onboard su YouTube (anche come \"non in elenco\") e incolla qui il link.")}</span></div>
          <fieldset className="campo sceltaVis">
            <legend>{t("Chi lo vede")}</legend>
            <label><input type="radio" name="pvis" checked={bozza.visibilita === "pubblico"} onChange={() => setBozza({ ...bozza, visibilita: "pubblico" })} />
              <span><b>{t("Tutti")}</b> — {t("compare nella tua scheda: è anche pubblicità.")}</span></label>
            <label><input type="radio" name="pvis" checked={bozza.visibilita === "allievi"} onChange={() => setBozza({ ...bozza, visibilita: "allievi" })} />
              <span><b>{t("Solo i tuoi allievi")}</b> — {t("chi ha ore con te o una sessione negli ultimi 60 giorni.")}</span></label>
          </fieldset>

          <div className="campo"><label htmlFor="pimg">{t("Immagini (fino a 6, max 10 MB l'una)")}</label>
            {bozza.immagini.length > 0 && (
              <div className="postImmagini" style={{ marginBottom: 8 }}>
                {bozza.immagini.map((i) => (
                  <div key={i.id} className="postImg">
                    {i.url && <img src={i.url} alt={i.nome_file} />}
                    <button className="togliImg" disabled={invio} onClick={() => togliImmagine(i)} aria-label={t("Togli {0}", i.nome_file)}>×</button>
                  </div>
                ))}
              </div>
            )}
            {attivo ? (
              <input id="pimg" type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={invio || !bozza.titolo.trim()}
                     onChange={(e) => { const fs = Array.from(e.target.files || []); e.target.value = ""; if (fs.length) salva(fs); }} />
            ) : <span className="nota">{t("Le immagini saranno disponibili appena l'archivio file è attivo.")}</span>}
            {attivo && !bozza.titolo.trim() && <span className="nota">{t("Scrivi prima il titolo.")}</span>}
          </div>
          {prog && <BarraProgresso valore={prog.valore} etichetta={t("Caricamento di {0}", prog.nome)} />}
          {idVideo && <p className="nota">{t("Anteprima del video dopo il salvataggio.")}</p>}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
            <button className="b b-rosso" disabled={invio || !bozza.titolo.trim()} onClick={() => salva([])}>{bozza.id ? t("Salva modifiche") : t("Pubblica")}</button>
            {bozza.id && <button className="b b-ghost" disabled={invio} onClick={() => elimina(bozza)}>{t("Elimina post")}</button>}
          </div>
        </div>
        <div style={{ height: 40 }} />
      </div>
    );
  }

  return (
    <div className="w colonna">
      <div className="paginaTesta"><h1 className="paginaTitolo">{t("Questa settimana")}</h1><span className="paginaConta">{t("Consigli della settimana, onboard, immagini")}</span></div>
      {avvisi}
      <div className="notaBox"><p>{t("Quello che pubblichi qui compare nella tua scheda. I post \"Tutti\" li vede ogni pilota che cerca un coach; quelli \"Solo allievi\" solo chi ha ore con te o una sessione negli ultimi 60 giorni.")}</p></div>
      <button className="b b-rosso" style={{ marginTop: 14 }} onClick={() => apri(null)}>{t("Nuovo post")}</button>
      <div className="stit"><span>{t("Pubblicati")}</span><span>{tr(posts.length)}</span></div>
      <div className="blocco" style={{ marginBottom: 40 }}>
        {posts.length === 0 && <VuotoEsplicito>{t("Ancora nessun post. Inizia dalla serie che segui questa settimana.")}</VuotoEsplicito>}
        {posts.map((p) => (
          <PostSettimana key={p.id} p={p} azioni={
            <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
              <button className="b b-ghost" onClick={() => apri(p)}>{t("Modifica")}</button>
              <button className="b b-ghost" onClick={() => elimina(p)}>{t("Elimina")}</button>
            </div>} />
        ))}
      </div>
    </div>
  );
}

/* Coach: archivio file condiviso con gli allievi. */
function CoachFile({ allievi }) {
  const [d, setD] = useState(anyOf(null));
  const [errore, setErrore] = useState(anyOf(null));
  const [esito, setEsito] = useState("");
  const [invio, setInvio] = useState(false);
  const [prog, setProg] = useState(anyOf(null));
  const [file, setFile] = useState(anyOf(null));
  const [f, setF] = useState({ cartella: "setup", titolo: "", auto: "", pista: "", visibilita: "allievi", pilota_id: "" });
  const [filtro, setFiltro] = useState("");
  const inputRef = useRef(anyOf(null));
  const carica = async () => setD(await api("GET", "/api/coach-area/file"));
  useEffect(() => { carica().catch(setErrore); }, []);
  const prova = async (fn, msg = "") => {
    setErrore(null); setEsito(""); setInvio(true);
    try { await fn(); if (msg) setEsito(msg); } catch (e) { setErrore(e); } finally { setInvio(false); setProg(null); }
  };
  if (!d && !errore) return <Caricamento />;
  const est = d?.estensioni?.[f.cartella] || [];
  const extFile = file ? (file.name.match(/\.([A-Za-z0-9]{1,10})(?: \d{1,3})?$/)?.[1] || "").toLowerCase() : "";
  const extOk = !file || est.includes(extFile);
  const troppoGrande = file && d && file.size > d.limite_file;
  const carica1 = () => prova(async () => {
    setProg({ valore: 0 });
    await caricaFile("/api/coach-area/file", { cartella: f.cartella, titolo: f.titolo.trim() || undefined, auto: f.auto.trim() || undefined,
      pista: f.pista.trim() || undefined, visibilita: f.visibilita, pilota_id: f.visibilita === "allievo" ? f.pilota_id : undefined },
      file, (v) => setProg({ valore: v }));
    setFile(null); if (inputRef.current) inputRef.current.value = "";
    setF({ ...f, titolo: "" });
    await carica();
  }, t("File caricato: i tuoi allievi lo trovano nei loro materiali."));
  const elimina = (x) => {
    if (!window.confirm(t("Eliminare {0}? Gli allievi non lo vedranno più.", x.nome_file))) return;
    prova(async () => { await api("DELETE", `/api/coach-area/file/${x.id}`); await carica(); }, t("File eliminato."));
  };
  const lista = (d?.file || []).filter((x) => !filtro || x.cartella === filtro);
  const pct = d ? Math.min(1, d.usato / d.limite) : 0;

  return (
    <div className="w colonna">
      <div className="paginaTesta"><h1 className="paginaTitolo">{t("File")}</h1><span className="paginaConta">{t("Setup, giri, replay e telemetria per i tuoi allievi")}</span></div>
      {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
      {esito && <div className="notaBox" role="status"><p>{esito}</p></div>}
      {d && !d.attivo && <div className="notaBox ambra"><p><b>{t("Archivio non ancora attivo.")}</b>{" "}{t("Si attiva appena CORDA collega lo spazio per i file. Puoi già vedere come funziona.")}</p></div>}
      {d && (
        <>
          <div className="stit"><span>{t("Spazio usato")}</span><span>{pesoFile(d.usato)} / {pesoFile(d.limite)}</span></div>
          <BarraProgresso valore={pct} etichetta={t("Spazio usato")} />

          <div className="stit"><span>{t("Carica un file")}</span></div>
          <div className="blocco">
            <div className="campo"><label htmlFor="fcart">{t("Cartella")}</label>
              <select id="fcart" value={f.cartella} onChange={(e) => setF({ ...f, cartella: e.target.value })}>
                {CARTELLE_FILE.map((c) => <option key={c.k} value={c.k}>{tr(c.nome)} — {tr(c.desc)}</option>)}
              </select></div>
            <div className="campo"><label htmlFor="ffile">{t("File (max {0})", pesoFile(d.limite_file))}</label>
              <input id="ffile" ref={inputRef} type="file" disabled={!d.attivo || invio}
                     onChange={(e) => setFile(e.target.files?.[0] || null)} />
              <span className="nota" style={{ marginTop: 4 }}>{t("Formati: {0}. Per più file insieme, usa uno .zip.", est.map((x) => "." + x).join(", "))}</span>
              {!extOk && <span className="errCampo">{t("Questo formato non va nella cartella {0}.", nomeCartella(f.cartella))}</span>}
              {troppoGrande && <span className="errCampo">{t("Il file supera {0}: comprimilo o dividilo.", pesoFile(d.limite_file))}</span>}
            </div>
            <div className="campo"><label htmlFor="ftit">{t("Titolo (facoltativo)")}</label>
              <input id="ftit" value={f.titolo} maxLength={120} placeholder={t("Es. Setup qualifica, asciutto")} onChange={(e) => setF({ ...f, titolo: e.target.value })} /></div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div className="campo"><label htmlFor="fauto">{t("Auto")}</label>
                <input id="fauto" value={f.auto} maxLength={80} onChange={(e) => setF({ ...f, auto: e.target.value })} /></div>
              <div className="campo"><label htmlFor="fpista">{t("Pista")}</label>
                <input id="fpista" value={f.pista} maxLength={80} onChange={(e) => setF({ ...f, pista: e.target.value })} /></div>
            </div>
            <fieldset className="campo sceltaVis">
              <legend>{t("Chi lo vede")}</legend>
              <label><input type="radio" name="fvis" checked={f.visibilita === "allievi"} onChange={() => setF({ ...f, visibilita: "allievi" })} /><span>{t("Tutti i tuoi allievi")}</span></label>
              <label><input type="radio" name="fvis" checked={f.visibilita === "allievo"} onChange={() => setF({ ...f, visibilita: "allievo" })} disabled={!allievi.length} /><span>{t("Un solo allievo")}</span></label>
            </fieldset>
            {f.visibilita === "allievo" && (
              <div className="campo"><label htmlFor="fall">{t("Allievo")}</label>
                <select id="fall" value={f.pilota_id} onChange={(e) => setF({ ...f, pilota_id: e.target.value })}>
                  <option value="">{t("Scegli…")}</option>
                  {allievi.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
                </select></div>
            )}
            {prog && <BarraProgresso valore={prog.valore} etichetta={t("Caricamento")} />}
            {prog && <p className="nota">{t("Caricamento {0}%: non chiudere la pagina.", Math.round(prog.valore * 100))}</p>}
            <button className="b b-rosso" style={{ marginTop: 12 }}
                    disabled={invio || !d.attivo || !file || !extOk || troppoGrande || (f.visibilita === "allievo" && !f.pilota_id)}
                    onClick={carica1}>{t("Carica")}</button>
          </div>

          <div className="stit"><span>{t("I tuoi file")}</span><span>{tr(d.file.length)}</span></div>
          <div className="filtriNote" style={{ marginTop: 0, marginBottom: 10 }}>
            <button data-on={!filtro ? "1" : "0"} onClick={() => setFiltro("")}>{t("Tutti")}</button>
            {CARTELLE_FILE.map((c) => <button key={c.k} data-on={filtro === c.k ? "1" : "0"} onClick={() => setFiltro(c.k)}>{tr(c.nome)}</button>)}
          </div>
          <div className="blocco" style={{ marginBottom: 40 }}>
            {lista.length === 0 && <VuotoEsplicito>{t("Nessun file qui.")}</VuotoEsplicito>}
            {lista.map((x) => <RigaFile key={x.id} x={x} perCoach
              scarica={() => prova(() => scaricaDa(`/api/coach-area/file/${x.id}/scarica`))} elimina={() => elimina(x)} invio={invio} />)}
          </div>
        </>
      )}
    </div>
  );
}

function RigaFile({ x, scarica, elimina = anyOf(null), invio = false, perCoach = false }) {
  return (
    <div className="riga rigaFile">
      <span className="rigaFileTesto">
        <b>{x.titolo || x.nome_file}</b>
        <span className="nn">
          {[nomeCartella(x.cartella), x.auto, x.pista, pesoFile(x.dimensione), tr(fmtData(dataIso(new Date(x.creato_il))))].filter(Boolean).join(" · ")}
          {x.titolo && <> · {x.nome_file}</>}
          {perCoach && <> · {x.visibilita === "allievo" ? t("solo per {0}", x.pilota_nome || t("un allievo")) : t("tutti gli allievi")}</>}
          {!perCoach && x.visibilita === "allievo" && <> · {t("solo per te")}</>}
        </span>
      </span>
      <span style={{ display: "flex", gap: 8 }}>
        <button className="b b-ghost" disabled={invio} onClick={scarica}>{t("Scarica")}</button>
        {elimina && <button className="b b-ghost" disabled={invio} onClick={elimina} aria-label={t("Elimina {0}", x.nome_file)}>×</button>}
      </span>
    </div>
  );
}

/* Pilota: i materiali dei suoi coach. */
function MaterialiPilota() {
  const [d, setD] = useState(anyOf(null));
  const [errore, setErrore] = useState(anyOf(null));
  const [filtro, setFiltro] = useState("");
  useEffect(() => { api("GET", "/api/pilota/materiali").then(setD).catch(setErrore); }, []);
  if (!d && !errore) return <Caricamento />;
  const file = (d?.file || []).filter((x) => !filtro || x.cartella === filtro);
  const perCoach = new Map();
  file.forEach((x) => { if (!perCoach.has(x.coach_id)) perCoach.set(x.coach_id, { nome: x.coach_nome, file: [] }); perCoach.get(x.coach_id).file.push(x); });
  return (
    <div className="w colonna">
      <div className="paginaTesta"><h1 className="paginaTitolo">{t("Materiali")}</h1><span className="paginaConta">{t("I file che i tuoi coach condividono con te")}</span></div>
      {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
      {d && (
        <>
          <div className="filtriNote" style={{ marginBottom: 10 }}>
            <button data-on={!filtro ? "1" : "0"} onClick={() => setFiltro("")}>{t("Tutti")}</button>
            {CARTELLE_FILE.map((c) => <button key={c.k} data-on={filtro === c.k ? "1" : "0"} onClick={() => setFiltro(c.k)}>{tr(c.nome)}</button>)}
          </div>
          {perCoach.size === 0 && (
            <div className="blocco"><VuotoEsplicito>{d.file.length === 0
              ? t("Nessun file per ora. I coach con cui hai ore o una sessione recente possono condividere qui setup, giri, replay e telemetria.")
              : t("Nessun file in questa cartella.")}</VuotoEsplicito></div>
          )}
          {[...perCoach.entries()].map(([id, c]) => (
            <React.Fragment key={id}>
              <div className="stit"><span>{c.nome}</span><span>{tr(c.file.length)}</span></div>
              <div className="blocco">
                {c.file.map((x) => (
                  <div key={x.id}>
                    <RigaFile x={x} scarica={() => scaricaDa(`/api/pilota/materiali/${x.id}/scarica`).catch(setErrore)} />
                  </div>
                ))}
              </div>
            </React.Fragment>
          ))}
          <div style={{ height: 40 }} />
        </>
      )}
    </div>
  );
}

/* ------------------------------ TELEMETRIA ------------------------------
   L'app CORDA Telemetria sul PC di chi guida manda da sola le sessioni di
   iRacing, divise in giri. Qui: collegare l'app con il codice di 6 cifre,
   scollegare un PC, vedere le sessioni e i giri con le condizioni della
   pista. Il coach vede quelle dei suoi allievi e collega l'app per i suoi
   giri di riferimento. Chi vede cosa lo decide il server. */
const fmtGiro = (s) => {
  if (s == null) return "—";
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}:${r.toFixed(3).padStart(6, "0").replace(".", ",")}`;
};
const TIPI_GIRO = { uscita: "Uscita dai box", valido: "Valido", nonvalido: "Non valido", rientro: "Rientro ai box", incompleto: "Incompleto" };
const PUNTI_VENTO = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
// tipo di sessione di iRacing in parole semplici
const tipoSessione = (x) => {
  const s = String(x || "").toLowerCase();
  if (!s) return "";
  if (s.includes("test")) return "Test drive";
  if (s.includes("qualif")) return "Qualifica";
  if (s.includes("race") || s.includes("heat")) return "Gara";
  if (s.includes("warm")) return "Warm-up";
  if (s.includes("practice")) return "Prove libere";
  return x;
};
const condBreve = (c) => !c ? [] : [`${t("Aria")} ${num1(c.aria)} °C`, `${t("Pista")} ${num1(c.pista)} °C`, `${t("Umidità")} ${Math.round(c.umidita)}%`,
  `${t("Vento")} ${Math.round(c.ventoKmh)} km/h ${t("da {0}", daDove(c.ventoDa))}`, [tr(c.cielo), tr(c.asfalto)].filter(Boolean).join(", ")];
const daDove = (g) => PUNTI_VENTO[Math.round((((g % 360) + 360) % 360) / 45) % 8];
const dataOra = (iso) => iso ? new Date(iso).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
const num1 = (x) => (Math.round(x * 10) / 10).toLocaleString(locale());
const sec2 = (x) => x.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* ── Indice della pista ─────────────────────────────────────────────
   Calcolato dal server (server/src/telemetria/indice.ts): confronta le
   sessioni asciutte con la stessa pista e la stessa auto. 100% = la pista
   più veloce, 0% = la più lenta. Il front-end mostra soltanto. */
function IndicePista({ ix, esteso = false }) {
  if (!ix) return null;
  if (ix.escluso) return <span className="teleIx teleIxNota">{ix.escluso === "bagnata" ? t("Pista bagnata: fuori dal confronto") : t("Condizioni non registrate: fuori dal confronto")}</span>;
  if (ix.percentuale == null) return esteso ? <span className="teleIx teleIxNota">{t("Indice della pista: serve un'altra sessione con la stessa pista e la stessa auto per confrontare le condizioni.")}</span> : null;
  const p = ix.percentuale;
  return (
    <span className="teleIx" data-esteso={esteso ? "1" : "0"}>
      <span className="teleIxTesta">
        <span className="nn">{t("Condizioni pista")}</span>
        {ix.piu_veloce ? <i className="teleIxBadge" data-v="1">⚡ {t("PIÙ VELOCE")}</i> : ix.piu_lenta ? <i className="teleIxBadge" data-v="0">{t("PIÙ LENTA")}</i> : null}
        <b className="mn teleIxPct">{p}%</b>
      </span>
      <span className="teleIxBarra" role="img" aria-label={t("Condizioni pista {0}% (100% = la più veloce)", p)}><i style={{ width: `${Math.max(p, 2)}%` }} data-v={livelloPista(p)} /></span>
      <span className="nn teleIxRiga">{ix.piu_veloce
        ? t("La pista più veloce di {0} sessioni su questa pista con questa auto", ix.confrontate)
        : t("+{0} s al giro per le condizioni · tempo corretto {1}", sec2(ix.secondi), fmtGiro(ix.corretto))}</span>
    </span>
  );
}

/* Livello per colori e simboli: "2" ≥ 75% (veloce), "1" ≤ 30% (lenta), "0" in mezzo. */
const livelloPista = (p) => (p >= 75 ? "2" : p <= 30 ? "1" : "0");

/* Simbolo in basso a destra di ogni sessione: fulmine verde, meno grigio,
   avviso giallo, goccia per la pista bagnata. */
function SimboloPista({ ix }) {
  if (!ix) return null;
  let tipo = "", testo = "";
  if (ix.escluso === "bagnata") { tipo = "acqua"; testo = t("Pista bagnata"); }
  else if (!ix.escluso && ix.percentuale != null) {
    const l = livelloPista(ix.percentuale);
    tipo = l === "2" ? "veloce" : l === "1" ? "lenta" : "media";
    testo = l === "2" ? t("Condizioni veloci") : l === "1" ? t("Condizioni lente") : t("Condizioni nella media");
  }
  if (!tipo) return null;
  const forme = {
    veloce: <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z" fill="currentColor" />,
    media: <rect x="5" y="10.5" width="14" height="3" rx="1.5" fill="currentColor" />,
    lenta: <><path d="M12 3 2 21h20L12 3z" fill="currentColor" /><rect x="11" y="9" width="2" height="6.5" rx="1" fill="var(--nero2)" /><circle cx="12" cy="18" r="1.2" fill="var(--nero2)" /></>,
    acqua: <path d="M12 2.5C9 7 6 10.4 6 14.2a6 6 0 0 0 12 0C18 10.4 15 7 12 2.5z" fill="currentColor" />,
  };
  return <span className="teleSimbolo" data-tipo={tipo} title={testo} role="img" aria-label={testo}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">{forme[tipo]}</svg></span>;
}

function PerchePista({ ix, c }) {
  if (!ix || ix.escluso || ix.percentuale == null || ix.piu_veloce) return null;
  const voci = [
    [t("Gommatura"), ix.voci.gommatura, ix.gommatura_nota ? "" : t("non indicata: contata come media")],
    [t("Temperatura pista"), ix.voci.pista, ""],
    [t("Temperatura aria"), ix.voci.aria, ""],
    [t("Umidità"), ix.voci.umidita, ""],
  ];
  return (
    <div className="tele-perche">
      <p className="nota" style={{ margin: "14px 0 6px" }}><b>{t("Perché")}</b> · {t("secondi al giro rispetto alla sessione con la pista più veloce")}</p>
      {voci.map(([n, v, nota]) => (
        <div className="riga tele-voce" key={n}>
          <span>{n}{nota && <span className="nn"> · {nota}</span>}</span>
          <span className={"mn " + (v > 0.004 ? "teleNo" : v < -0.004 ? "teleBest" : "nn")}>{Math.abs(v) < 0.005 ? "=" : (v > 0 ? "+" : "−") + sec2(Math.abs(v)) + " s"}</span>
        </div>
      ))}
      <div className="riga tele-voce">
        <span>{t("Vento")}{c ? <span className="nn"> · {Math.round(c.ventoKmh)} km/h {t("da {0}", daDove(c.ventoDa))}</span> : null}</span>
        <span className="nn">{t("non conta")}</span>
      </div>
      <p className="nota" style={{ marginBottom: 0 }}>{t("Pista più pulita, più fresca e meno umida = giro più veloce. Le stime sono indicative: servono a confrontare le sessioni, non a prevedere il tempo esatto.")}</p>
    </div>
  );
}

/* ── Benvenuto in accesso anticipato ───────────────────────────────
   Una volta sola per account e area (ricordato nel browser): spiega cosa si
   può fare subito e cosa arriva al lancio. Sparisce da sé quando su Render
   ACCESSO_ANTICIPATO torna false. */
const chiaveBenvenuto = (id, ruolo) => `corda-benvenuto:${id}:${ruolo}`;
const benvenutoVisto = (id, ruolo) => { try { return localStorage.getItem(chiaveBenvenuto(id, ruolo)) === "1"; } catch { return true; } };

function BenvenutoAnticipato({ ruolo, nome, email, vai, chiudi }) {
  const coach = ruolo === "coach";
  const ora = coach
    ? [t("Scrivi la presentazione e scegli vetture e lingue."), t("Apri l'agenda con i tuoi orari."), t("Crea i pacchetti di ore con i tuoi prezzi.")]
    : [t("Guarda i coach: iRating, vetture, lingua e prezzi."), t("Completa la tua Scheda Pilota, così il coach ti conosce già."), t("Scrivi a un coach in chat per farti consigliare.")];
  const lancio = coach
    ? [t("I piloti comprano le ore e prenotano dal tuo calendario."), t("Inserisci i dati fiscali e fai la verifica dei pagamenti con Stripe: bastano pochi minuti."), t("Ricevi il compenso dopo ogni sessione.")]
    : [t("Acquisto dei pacchetti di ore."), t("Prenotazione delle sessioni dal calendario del coach."), t("Abbonamento alla telemetria.")];
  const fatto = (dove) => { chiudi(); if (dove) vai(dove); window.scrollTo(0, 0); };
  return (
    <div className="w benvenuto">
      <div className="paginaTesta">
        <h1 className="paginaTitolo">{t("Benvenuto in CORDA, {0}", nome || "")}</h1>
      </div>
      <p className="benvenutoLead">{coach
          ? t("Siamo in accesso anticipato: prepara il profilo adesso, così al lancio sei tra i primi coach che i piloti vedono.")
          : t("Siamo in accesso anticipato: i coach stanno preparando profili e agende, le prenotazioni apriranno a breve.")}</p>
      <div className="benvenutoGriglia">
        <div className="blocco"><h2 className="h3">{t("Cosa puoi fare adesso")}</h2>
          <ul className="benvenutoVoci si">{ora.map((x) => <li key={x}>{x}</li>)}</ul></div>
        <div className="blocco"><h2 className="h3">{t("Cosa arriva al lancio")}</h2>
          <ul className="benvenutoVoci">{lancio.map((x) => <li key={x}>{x}</li>)}</ul></div>
      </div>
      <p className="nota">{coach
        ? t("Compari nell'elenco dei coach quando hai presentazione, lingue e almeno un pacchetto di ore. Il giorno dell'apertura ti scriviamo a {0}.", email)
        : t("Il giorno dell'apertura ti scriviamo a {0}: non devi fare altro.", email)}</p>
      <div className="ctas" style={{ marginTop: 18 }}>
        <button className="b b-blu b-lg" onClick={() => fatto(coach ? "profilo" : "scheda")}>{coach ? t("Completa il profilo") : t("Completa la Scheda Pilota")}</button>
        <button className="b b-ghost b-lg" onClick={() => fatto(coach ? "" : "cerca")}>{coach ? t("Vai alla tua area") : t("Guarda i coach")}</button>
      </div>
    </div>
  );
}

/* ── Abbonamento alla telemetria (pilota) ───────────────────────────
   Prezzo, stato e regole arrivano dal server; il pagamento è su Stripe. */
const prezzoMese = (c) => `${eur2((c ?? 0) / 100)} €`;
const dataLunga = (iso) => iso ? new Date(iso).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" }) : "";

function AbbonatiTelemetria({ acc, ritorno }) {
  const [invio, setInvio] = useState(false);
  const [errore, setErrore] = useState(anyOf(null));
  const abbonati = async () => {
    setInvio(true); setErrore(null);
    try { const r = await api("POST", "/api/tele/abbonamento", { corpo: {} }); window.location.assign(r.checkout_url); }
    catch (e) { setErrore(e); setInvio(false); }
  };
  const voci = [
    [t("Analisi di ogni giro"), t("Velocità, pedali, sterzo e marce metro per metro, con il delta sul tuo giro migliore o su quello del tuo coach.")],
    [t("Curve e settori di iRacing"), t("Dove guadagni e dove perdi, curva per curva e microsettore per microsettore, con il giro ideale.")],
    [t("Stile di guida e assetto"), t("Cerchio dell'aderenza, forma della frenata, costanza, sospensioni, gomme.")],
    [t("Diretta"), t("Mentre guidi, il tuo coach vede la telemetria in tempo reale.")],
    [t("App per Windows"), t("Si accende da sola con iRacing e manda i giri a fine sessione. Tu guidi e basta.")],
  ];
  return (
    <div className="w">
      <div className="paginaTesta"><h1 className="paginaTitolo">{t("Telemetria")}</h1></div>
      {ritorno === "annullato" && <div className="notaBox"><p>{t("Hai annullato il pagamento: nessun addebito. Puoi abbonarti quando vuoi.")}</p></div>}
      {ritorno === "ok" && <div className="notaBox ambra"><p>{t("Pagamento ricevuto: stiamo attivando l'abbonamento. Ricarica la pagina tra qualche secondo.")}</p></div>}
      {acc?.abbonamento && !acc.abbonamento.attivo && acc.abbonamento.stato === "canceled" && <div className="notaBox"><p>{t("Il tuo abbonamento è chiuso. Le sessioni che avevi caricato restano qui: abbonati di nuovo per rivederle e caricarne altre.")}</p></div>}
      <div className="blocco teleAbb">
        <div className="teleAbbPrezzo"><b className="mn">{prezzoMese(acc?.prezzo_cents)}</b><span>{t("al mese")}</span></div>
        <ul className="teleAbbVoci">
          {voci.map(([h, p]) => <li key={h}><b>{h}</b><span>{p}</span></li>)}
        </ul>
        {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
        {ACCESSO_ANTICIPATO ? (<>
          <button className="b b-blu b-lg" style={{ width: "100%" }} disabled>{t("Disponibile al lancio")}</button>
          <p className="nota">{t("Siamo in accesso anticipato: l'abbonamento si apre insieme alle prenotazioni. Ti avvisiamo noi via email il giorno dell'apertura.")}</p>
        </>) : (
        <button className="b b-blu b-lg" style={{ width: "100%" }} disabled={invio} onClick={abbonati}>
          {invio ? t("Apro il pagamento…") : t("Abbonati a {0} al mese", prezzoMese(acc?.prezzo_cents))}</button>)}
        <p className="nota">{t("Paghi con Stripe, in modo sicuro. Disdici quando vuoi con un clic: resta attivo fino alla fine del mese pagato. Entro {0} giorni dal primo abbonamento puoi chiedere il rimborso completo.", acc?.recesso_giorni ?? 14)}</p>
        <p className="nota">{t("Il tuo coach su CORDA vede la tua telemetria senza costi in più.")}</p>
      </div>
    </div>
  );
}

function GestioneAbbonamento({ acc, ricarica }) {
  const [invio, setInvio] = useState(false);
  const [errore, setErrore] = useState(anyOf(null));
  const [esito, setEsito] = useState("");
  const a = acc?.abbonamento;
  if (acc?.motivo !== "abbonamento" || !a) return null;
  const fai = async (azione, conferma) => {
    if (conferma && !window.confirm(conferma)) return;
    setInvio(true); setErrore(null); setEsito("");
    try {
      const r = await api("POST", `/api/tele/abbonamento/${azione}`, { corpo: {} });
      if (azione === "recesso") setEsito(t("Abbonamento chiuso: ti rimborsiamo {0} sulla carta (arrivano in 5–10 giorni).", `${eur2(r.rimborsato_cents / 100)} €`));
      await ricarica();
    } catch (e) { setErrore(e); } finally { setInvio(false); }
  };
  return (
    <div className="w" style={{ paddingTop: 0 }}>
      <div className="stit"><span>{t("Il tuo abbonamento")}</span><span>{prezzoMese(acc.prezzo_cents)}{" "}{t("al mese")}</span></div>
      <div className="blocco" style={{ marginBottom: 40 }}>
        {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
        {esito && <div className="notaBox"><p>{esito}</p></div>}
        <div className="riga"><span>{t("Stato")}</span><b>{a.stato === "past_due" ? t("Pagamento in ritardo") : a.disdetto ? t("Disdetto") : t("Attivo")}</b></div>
        {a.fine_periodo && <div className="riga"><span>{a.disdetto ? t("Attivo fino al") : t("Prossimo rinnovo")}</span><b className="mn">{dataLunga(a.fine_periodo)}</b></div>}
        {a.stato === "past_due" && <p className="nota">{t("L'ultimo addebito non è riuscito: Stripe riprova da solo nei prossimi giorni. Se la carta è scaduta, disdici e abbonati di nuovo con una carta valida.")}</p>}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
          {a.disdetto
            ? <button className="b b-blu" disabled={invio} onClick={() => fai("riattiva", "")}>{t("Riattiva il rinnovo")}</button>
            : <button className="b b-ghost" disabled={invio} onClick={() => fai("disdici", t("Disdire? La telemetria resta attiva fino al {0}, poi non si rinnova più.", dataLunga(a.fine_periodo)))}>{t("Disdici")}</button>}
          {a.recesso_possibile && (
            <button className="b b-ghost" disabled={invio} onClick={() => fai("recesso", t("Chiudere subito l'abbonamento e ricevere il rimborso completo? La telemetria si spegne adesso."))}>{t("Recedi e rimborsa")}</button>
          )}
        </div>
        {a.recesso_possibile && <p className="nota">{t("Recesso: fino al {0} puoi chiudere subito e riavere tutto quello che hai pagato.", dataLunga(a.recesso_fino))}</p>}
      </div>
    </div>
  );
}

function TelemetriaPilota({ acc, ricarica, ritorno }) {
  if (!acc) return <Caricamento />;
  if (!acc.attiva) return <AbbonatiTelemetria acc={acc} ritorno={ritorno} />;
  return (
    <>
      {ritorno === "ok" && acc.motivo === "abbonamento" && <div className="w" style={{ paddingBottom: 0 }}><div className="notaBox"><p><b>{t("Abbonamento attivo.")}</b>{" "}{t("Collega l'app sul tuo PC e i prossimi giri arriveranno qui.")}</p></div></div>}
      <Telemetria />
      <GestioneAbbonamento acc={acc} ricarica={ricarica} />
    </>
  );
}

function CollegaApp({ perCoach }) {
  const [acc, setAcc] = useState(anyOf(null));
  const [disp, setDisp] = useState(anyOf(null));
  const [codice, setCodice] = useState(anyOf(null));
  const [ora, setOra] = useState(Date.now());
  const [errore, setErrore] = useState(anyOf(null));
  const [invio, setInvio] = useState(false);
  const carica = () => api("GET", "/api/tele/dispositivi").then((r) => setDisp(r.dispositivi)).catch(setErrore);
  useEffect(() => { api("GET", "/api/tele/accesso").then(setAcc).catch(() => {}); carica(); }, []);
  // mentre il codice è valido: conto alla rovescia e controllo se l'app si è collegata
  useEffect(() => {
    if (!codice) return;
    const tm = setInterval(() => setOra(Date.now()), 1000);
    const ck = setInterval(() => api("GET", "/api/tele/dispositivi").then((r) => {
      setDisp((prima) => { if (prima && r.dispositivi.length > prima.length) setCodice(null); return r.dispositivi; });
    }).catch(() => {}), 5000);
    return () => { clearInterval(tm); clearInterval(ck); };
  }, [codice]);
  const chiedi = async () => {
    setErrore(null); setInvio(true);
    try { setCodice(await api("POST", "/api/tele/codice")); setOra(Date.now()); } catch (e) { setErrore(e); } finally { setInvio(false); }
  };
  const scollega = async (d) => {
    if (!window.confirm(t("Scollegare {0}? Le nuove sessioni di quel PC non arriveranno più finché non lo ricolleghi.", d.nome))) return;
    try { await api("DELETE", `/api/tele/dispositivi/${d.id}`); carica(); } catch (e) { setErrore(e); }
  };
  const resta = codice ? Math.max(0, Math.round((new Date(codice.scade_il).getTime() - ora) / 1000)) : 0;
  return (
    <>
      <div className="stit"><span>{perCoach ? t("L'app per i tuoi giri di riferimento") : t("L'app sul tuo PC")}</span><span>{disp ? tr(disp.length) : ""}</span></div>
      <div className="blocco">
        {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
        <p className="nota" style={{ marginTop: 0 }}>
          {perCoach
            ? t("Registra i tuoi giri con l'app CORDA Telemetria: il tuo giro migliore su ogni pista e auto diventa il riferimento con cui si confrontano i tuoi allievi.")
            : t("L'app CORDA Telemetria per Windows accende da sola la registrazione in iRacing e, a fine sessione, manda qui i tuoi giri. Tu guidi e basta.")}
        </p>
        {acc?.app_url
          ? <a className="b b-ghost" style={{ display: "inline-block", marginTop: 10, textDecoration: "none" }} href={acc.app_url} target="_blank" rel="noopener noreferrer">{t("Scarica l'app per Windows")}</a>
          : <p className="nota">{t("L'app è in prova: CORDA ti manda il file di installazione. Si installa sul PC dove usi iRacing.")}</p>}
        {disp && disp.map((d) => (
          <div className="riga" key={d.id}>
            <span><b>{d.nome}</b> <span className="nn">· {d.usato_il ? t("ultimo invio {0}", dataOra(d.usato_il)) : t("collegato {0}", dataOra(d.creato_il))}</span></span>
            <button className="b b-ghost" style={{ padding: "6px 12px", fontSize: 13 }} onClick={() => scollega(d)}>{t("Scollega")}</button>
          </div>
        ))}
        {codice && resta > 0 ? (
          <div className="teleCodice" aria-live="polite">
            <span className="nota" style={{ marginTop: 0 }}>{t("Scrivi questo codice nell'app sul PC")}</span>
            <b className="mn">{codice.codice.slice(0, 3)} {codice.codice.slice(3)}</b>
            <span className="nota" style={{ marginTop: 0 }}>{t("Vale ancora {0}:{1}. Quando l'app si collega, il PC compare qui sopra.", Math.floor(resta / 60), String(resta % 60).padStart(2, "0"))}</span>
          </div>
        ) : (
          <button className="b b-rosso" style={{ marginTop: 14 }} disabled={invio} onClick={chiedi}>{disp && disp.length ? t("Collega un altro PC") : t("Collega l'app")}</button>
        )}
      </div>
    </>
  );
}

/* ── Dashboard di un giro: tracce, mappa, curve, confronto ─────────────
   I campioni arrivano dal server (un punto ogni 2 m). Curve e punti curva
   si calcolano qui con lo stesso codice del server (server/src/telemetria):
   le zone delle curve vengono dal giro di riferimento, così i due giri si
   confrontano sugli stessi metri. */
const cacheGiri = new Map();
const caricaGiro = (sessione, numero) => {
  const k = `${sessione}:${numero}`;
  if (!cacheGiri.has(k)) cacheGiri.set(k, api("GET", `/api/tele/sessioni/${sessione}/giri/${numero}`).catch((e) => { cacheGiri.delete(k); throw e; }));
  return cacheGiri.get(k);
};
// indice del campione più vicino a un metro (i campioni sono a passo fisso)
const idxA = (g, m) => Math.max(0, Math.min(g.m.length - 1, Math.round((m - g.m[0]) / g.passo)));
// durante la cambiata iRacing segna per un attimo la folle: si tiene la marcia di prima
const marciaA = (g, i) => { let j = i; while (j > 0 && g.marcia[j] === 0 && g.v[j] > 20 && i - j < 30) j--; return g.marcia[j]; };
const valA = (g, k, m) => k === "marcia" ? marciaA(g, idxA(g, m)) : g[k][idxA(g, m)];
// tempo al metro, interpolato: serve per il delta
const tempoA = (g, m) => {
  const x = (m - g.m[0]) / g.passo, i = Math.max(0, Math.min(g.m.length - 2, Math.floor(x))), q = Math.max(0, Math.min(1, x - i));
  return g.t[i] + (g.t[i + 1] - g.t[i]) * q;
};
// Zona della curva sul giro base: da 50 m prima della frenata (o dell'alzata)
// a 100 m dopo il gas pieno, dentro i limiti trovati da trovaCurve. Lì si
// misurano il tempo nella curva e lo zoom delle tracce.
const zonaCurva = (base, c) => {
  const p = punti(base, c), passi = (m) => Math.round(m / base.passo);
  const inizio = p.frenata ?? p.ingresso ?? Math.max(c.da, c.minimo - passi(150));
  const fine = p.uscita != null ? p.uscita + passi(100) : c.minimo + passi(150);
  return { ...c, da: Math.max(c.da, inizio - passi(50)), a: Math.min(c.a, fine) };
};
// una curva trovata sul giro base, riportata sugli indici di un altro giro
const curvaSu = (c, base, g) => ({ ...c, da: idxA(g, base.m[c.da]), a: idxA(g, base.m[c.a]), minimo: idxA(g, base.m[c.minimo]) });
const segno = (x, d = 3) => `${x > 0 ? "+" : x < 0 ? "−" : "±"}${Math.abs(x).toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d })}`;
const metri = (m) => `${Math.round(m).toLocaleString(locale())} m`;

// Numeri ufficiali delle curve, come nella mappa di iRacing. iRacing non li manda
// nei dati: si tengono qui per pista (TrackID), con la frazione di giro in cui
// cade ogni curva. Una pista che non è in tabella mostra C1, C2… in ordine.
const CURVE_PISTE = {
  239: [ // Monza, circuito completo (GP)
    { n: "1-2", nome: "Prima Variante", da: .12, a: .20 },
    { n: "3", nome: "Curva Grande", da: .20, a: .30 },
    { n: "4-5", nome: "Variante della Roggia", da: .33, a: .40 },
    { n: "6", nome: "Lesmo 1", da: .42, a: .47 },
    { n: "7", nome: "Lesmo 2", da: .47, a: .53 },
    { n: "8-10", nome: "Variante Ascari", da: .63, a: .72 },
    { n: "11", nome: "Parabolica", da: .84, a: .95 },
  ],
};
// aggiunge a ogni curva trovata l'etichetta ufficiale (et) e il nome, se la pista è nota
const nomiCurve = (curve, base, pistaId, lung) => {
  const tab = CURVE_PISTE[pistaId];
  return curve.map((c) => {
    const f = lung > 0 ? base.m[c.minimo] / lung : -1;
    const u = tab?.find((x) => f >= x.da && f < x.a);
    return { ...c, et: u ? u.n : String(c.numero), nome: u?.nome || "" };
  });
};
const etCurva = (c) => `C${c.et ?? c.numero}`;

// colori delle due linee, scelti dall'utente e ricordati in questo browser
const COLORI_TELE = [["Viola", "#B08BFF"], ["Azzurro", "#5AB8FF"], ["Verde", "#4CC98A"], ["Giallo", "#F2C84B"], ["Arancio", "#F2994A"],
  ["Rosso", "#EF5A52"], ["Rosa", "#FF7AC6"], ["Bianco", "#E9EBEE"], ["Grigio", "#A3AAB4"]];
const COLORI_BASE = { sel: "#B08BFF", rif: "#A3AAB4" };
function useColoriTele() {
  const [c, setC] = useState(() => {
    try {
      const x = JSON.parse(localStorage.getItem("corda-tele-colori") || "{}");
      const ok = (v) => COLORI_TELE.some((p) => p[1] === v);
      return { sel: ok(x.sel) ? x.sel : COLORI_BASE.sel, rif: ok(x.rif) ? x.rif : COLORI_BASE.rif };
    } catch { return { ...COLORI_BASE }; }
  });
  const scegli = (k, v) => setC((o) => {
    const n = { ...o, [k]: v };
    try { localStorage.setItem("corda-tele-colori", JSON.stringify(n)); } catch { /* navigazione privata */ }
    return n;
  });
  return [c, scegli] as const;
}
const stileColori = (c) => anyOf({ "--cSel": c.sel, "--cRif": c.rif });

function SceltaColori({ colori, scegli, etSel, etRif }) {
  const riga = (k, et) => (
    <div className="teleColRiga">
      <span><i className={k === "sel" ? "teleTrSel" : "teleTrRif"} />{et}</span>
      <div>
        {COLORI_TELE.map(([n, v]) => (
          <button key={v} type="button" aria-label={tr(n)} title={tr(n)} data-on={colori[k] === v ? "1" : "0"} style={{ background: v }} onClick={() => scegli(k, v)} />
        ))}
      </div>
    </div>
  );
  return (
    <details className="teleColori">
      <summary>{t("Colori")}</summary>
      <div className="teleColPan">
        {riga("sel", etSel)}
        {riga("rif", etRif || t("Giro a confronto"))}
      </div>
    </details>
  );
}

// Schermo intero: la telemetria copre tutta la finestra. Dove il browser lo
// permette (PC, iPad) si chiede anche lo schermo intero vero, senza barre.
function usePieno() {
  const ref = useRef(anyOf(null));
  const [pieno, setPieno] = useState(false);
  const doc: any = document;
  const fsAttivo = () => doc.fullscreenElement || doc.webkitFullscreenElement;
  const apri = () => {
    setPieno(true);
    const el: any = ref.current, f = el && (el.requestFullscreen || el.webkitRequestFullscreen);
    try { if (f) Promise.resolve(f.call(el)).catch(() => {}); } catch { /* resta la vista a tutta finestra */ }
  };
  const chiudi = () => {
    setPieno(false);
    const f = doc.exitFullscreen || doc.webkitExitFullscreen;
    try { if (fsAttivo() && f) Promise.resolve(f.call(doc)).catch(() => {}); } catch { /* niente */ }
  };
  useEffect(() => {
    if (!pieno) return;
    const fuori = () => { if (!fsAttivo()) setPieno(false); };
    const tasto = (e) => { if (e.key === "Escape") setPieno(false); };
    const prima = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("fullscreenchange", fuori); document.addEventListener("webkitfullscreenchange", fuori);
    window.addEventListener("keydown", tasto);
    return () => {
      document.body.style.overflow = prima;
      document.removeEventListener("fullscreenchange", fuori); document.removeEventListener("webkitfullscreenchange", fuori);
      window.removeEventListener("keydown", tasto);
    };
  }, [pieno]);
  return { ref, pieno, apri, chiudi };
}
const puntatoreDito = () => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

function useLarghezza() {
  const ref = useRef(anyOf(null));
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const TRACCE = [
  { k: "delta", nome: "Delta (s)", h: 120, solo: "confronto" },
  { k: "v", nome: "Velocità (km/h)", h: 210 },
  { k: "gas", nome: "Gas (%)", h: 110, min: 0, max: 100 },
  { k: "freno", nome: "Freno (%)", h: 110, min: 0, max: 100 },
  { k: "marcia", nome: "Marcia", h: 90 },
  { k: "rpm", nome: "Giri motore (giri/min)", h: 90 },
  { k: "sterzo", nome: "Sterzo (°)", h: 120 },
];
// passo "tondo" della scala (1, 2, 2,5, 5 × 10ⁿ) per avere circa n righe
const passoTondo = (ampiezza, n) => {
  const grezzo = ampiezza / Math.max(1, n), mag = Math.pow(10, Math.floor(Math.log10(grezzo || 1)));
  const f = grezzo / mag;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
};
const fmtScala = (k, v, passo) => {
  const n = k === "delta" ? (passo < .01 ? 3 : passo < .1 ? 2 : 1) : passo < 1 ? 1 : 0;
  const s = Math.abs(v) < 1e-9 ? "0" : Math.abs(v).toLocaleString(locale(), { minimumFractionDigits: n, maximumFractionDigits: n });
  return (v < -1e-9 ? "−" : v > 1e-9 && k === "delta" ? "+" : "") + s;
};
// unità della velocità scelta dall'utente (km/h o mph), ricordata in questo browser
const fattoreV = (u) => u === "mph" ? 0.621371 : 1;
const etV = (u) => u === "mph" ? "mph" : "km/h";
const velU = (v, u) => `${Math.round(v * fattoreV(u))} ${etV(u)}`;
function useUnita() {
  const [u, setU] = useState(() => { try { return localStorage.getItem("corda-unita") === "mph" ? "mph" : "kmh"; } catch { return "kmh"; } });
  const scegli = (x) => { setU(x); try { localStorage.setItem("corda-unita", x); } catch { /* navigazione privata */ } };
  return [u, scegli] as const;
}
const fmtV = (k, v, u = "kmh") => k === "delta" ? `${segno(v)} s` : k === "marcia" ? (v === 0 ? "N" : v < 0 ? "R" : String(v))
  : k === "v" ? velU(v, u) : k === "sterzo" ? `${Math.round(v) < 0 ? "−" : ""}${Math.abs(Math.round(v))}°`
  : k === "rpm" ? Math.round(v).toLocaleString(locale()) : /^[sh][0-3]$/.test(k) ? `${num1(v)} mm` : `${Math.round(v)}%`;

// Tracce del giro tra i metri da e a. Con il mouse: passare legge i valori,
// trascinare seleziona un tratto da ingrandire. Col dito: toccare o trascinare
// legge i valori; con «Seleziona tratto» attivo il trascinamento seleziona.
// riempi: allunga le tracce in altezza fino al fondo della finestra (schermo intero).
// ABS e TC: i tratti in cui intervengono si colorano sulla velocità e sulle aree
// di freno (ABS, arancio) e gas (TC, azzurro). Il TC è una stima dello slittamento.
function Tracce({ sel, rif, da, a, cursore, setCursore, curve, base, onZoom = anyOf(null), seleziona = false, riempi = false, canali = TRACCE,
  unita = "kmh", vediAbs = false, vediTc = false, alto = false }) {
  const [ref, W] = useLarghezza();
  const [spazio, setSpazio] = useState(0);
  const [area, setArea] = useState(anyOf(null)); // [m0, m1] durante la selezione
  const trasc = useRef(anyOf(null));
  useEffect(() => {
    if (!riempi) { setSpazio(0); return; }
    const misura = () => {
      const el = ref.current; if (!el) return;
      const box = el.closest(".telePieno"), su = box ? box.scrollTop : 0;
      setSpazio(Math.max(0, window.innerHeight - (el.getBoundingClientRect().top + su) - 34));
    };
    misura(); window.addEventListener("resize", misura);
    return () => window.removeEventListener("resize", misura);
  }, [riempi, !!rif]);
  const SX = 48, DX = 8, L = Math.max(10, W - SX - DX), TESTA = 32, GAP = 12, PIEDE = 22;
  const x = (m) => SX + ((m - da) / (a - da || 1)) * L;
  const traccie = canali.filter((tc) => (tc.solo !== "confronto" || rif) && (tc.k === "delta" || !Array.isArray(sel[tc.k]) || sel[tc.k].some((v) => v !== 0)));
  const hBase = traccie.reduce((s, tc) => s + tc.h, 0), fisso = traccie.length * (TESTA + GAP) + PIEDE;
  const scala = spazio > 0 ? Math.max(.7, Math.min(4, (spazio - fisso) / hBase)) * (alto ? 1.4 : 1) : alto ? 1.6 : 1;
  const fv = fattoreV(unita);
  // serie di un canale tra da e a, ridotta a circa un punto per pixel
  const serie = (g, k) => {
    const i0 = idxA(g, da), i1 = idxA(g, a), salto = Math.max(1, Math.floor((i1 - i0) / Math.max(50, L)));
    const o = anyOf([]);
    const val = (i) => k === "delta" ? tempoA(g, g.m[i]) - tempoA(rif, g.m[i]) : k === "marcia" ? marciaA(g, i) : k === "v" ? g.v[i] * fv : g[k][i];
    for (let i = i0; i <= i1; i += salto) o.push([g.m[i], val(i), i, salto]);
    if (o.length && o[o.length - 1][0] < g.m[i1]) o.push([g.m[i1], val(i1), i1, 1]);
    return o;
  };
  let y0 = 0;
  const pannelli = traccie.map((tc) => {
    const s1 = serie(sel, tc.k), s2 = rif && tc.k !== "delta" ? serie(rif, tc.k) : null;
    const tutti = [...s1, ...(s2 || [])].map((p) => p[1]);
    let mn = tc.min ?? Math.min(...tutti), mx = tc.max ?? Math.max(...tutti);
    const h = Math.round(tc.h * scala);
    // righe della scala: circa una ogni 28 px, con valori tondi
    const nRighe = Math.max(2, Math.min(10, Math.floor(h / 28)));
    let passo;
    if (tc.k === "delta" || tc.k === "sterzo") {
      const e0 = Math.max(tc.k === "delta" ? .05 : 10, Math.abs(mn), Math.abs(mx));
      passo = passoTondo(2 * e0, nRighe); const e = Math.ceil(e0 / passo - 1e-9) * passo; mn = -e; mx = e;
    } else if (tc.k === "marcia") {
      mn = Math.min(0, mn); mx = Math.max(mn + 1, mx); passo = Math.max(1, Math.ceil((mx - mn) / nRighe));
      mn -= .3; mx += .3;
    } else if (tc.k === "v") {
      passo = passoTondo(Math.max(10, mx - mn), nRighe);
      mn = Math.max(0, Math.floor(mn / passo) * passo); mx = Math.ceil(mx / passo) * passo;
    } else passo = passoTondo(mx - mn, nRighe);
    if (mx - mn < 1e-6) mx = mn + 1;
    const scalaV = anyOf([]);
    for (let v = Math.ceil(mn / passo - 1e-9) * passo; v <= mx + 1e-9; v += passo) scalaV.push(Math.abs(v) < 1e-9 ? 0 : v);
    const top = y0 + TESTA;
    const y = (v) => top + h - ((v - mn) / (mx - mn)) * h;
    const P = (q) => `${x(q[0]).toFixed(1)},${y(q[1]).toFixed(1)}`, fondo = top + h;
    const path = (s) => s.map((q, i) => `${i ? "L" : "M"}${P(q)}`).join("");
    // segnali accesi (ABS, TC) su ogni punto: basta un campione acceso nel tratto ridotto
    const acceso = (arr) => arr ? s1.map((q) => { for (let j = q[2]; j < q[2] + q[3] && j < arr.length; j++) if (arr[j]) return true; return false; }) : null;
    const tratti = (f, chiuso) => {
      if (!f) return ""; let d = "";
      for (let i = 0; i < s1.length; i++) {
        if (!f[i]) continue;
        const i0 = Math.max(0, i - 1), i1 = Math.min(s1.length - 1, i + 1);
        if (i === 0 || !f[i - 1]) d += chiuso ? `M${x(s1[i0][0]).toFixed(1)},${fondo}L${P(s1[i0])}` : `M${P(s1[i0])}`;
        d += `L${P(s1[i])}`;
        if (i === s1.length - 1 || !f[i + 1]) d += `L${P(s1[i1])}` + (chiuso ? `L${x(s1[i1][0]).toFixed(1)},${fondo}Z` : "");
      }
      return d;
    };
    const fAbs = vediAbs ? acceso(sel.abs) : null, fTc = vediTc ? acceso(sel.tc) : null;
    const area = tc.k === "gas" || tc.k === "freno" ? `M${x(s1[0][0]).toFixed(1)},${fondo}L${s1.map(P).join("L")}L${x(s1[s1.length - 1][0]).toFixed(1)},${fondo}Z` : "";
    const p = { tc, top, h, y, mn, mx, passo, scalaV, d1: path(s1), d2: s2 ? path(s2) : "", area,
      abs: tc.k === "v" ? tratti(fAbs, false) : tc.k === "freno" ? tratti(fAbs, true) : "",
      tcd: tc.k === "v" ? tratti(fTc, false) : tc.k === "gas" ? tratti(fTc, true) : "" };
    y0 = top + h + GAP;
    return p;
  });
  const H = y0 + PIEDE - GAP;
  const metroDi = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.max(da, Math.min(a, da + ((e.clientX - r.left - SX) / L) * (a - da)));
  };
  const giu = (e) => {
    const m = metroDi(e);
    if (onZoom && (e.pointerType === "mouse" || seleziona)) {
      trasc.current = { m0: m, x0: e.clientX };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* niente */ }
    }
    setCursore(m);
  };
  const muovi = (e) => {
    const m = metroDi(e), tr0 = trasc.current;
    if (tr0 && Math.abs(e.clientX - tr0.x0) > 6) setArea([tr0.m0, m]);
    else setCursore(m);
  };
  const su = () => {
    const ar = area; trasc.current = null; setArea(null);
    if (ar && onZoom) {
      const m0 = Math.min(ar[0], ar[1]), m1 = Math.max(ar[0], ar[1]);
      if (m1 - m0 >= 20) onZoom([m0, m1]);
    }
  };
  const valDi = (k, g) => fmtV(k, valA(g, k, cursore), unita);
  const cx = cursore != null && cursore >= da && cursore <= a ? x(cursore) : null;
  return (
    <div ref={ref} className="teleTracce">
      {W > 0 && (
        <svg width={W} height={H} onPointerDown={giu} onPointerMove={muovi} onPointerUp={su} onPointerCancel={su}
          style={{ touchAction: seleziona ? "none" : "pan-y", display: "block", cursor: onZoom ? "crosshair" : "default" }} role="img" aria-label={t("Tracce del giro")}>
          {curve.map((c) => {
            const m = base.m[c.minimo]; if (m < da || m > a) return null;
            return <line key={c.numero} x1={x(m)} x2={x(m)} y1={TESTA - 2} y2={H - PIEDE + 2} className="teleCurvaLinea" />;
          })}
          {pannelli.map((p) => (
            <g key={p.tc.k}>
              <text x={2} y={p.top - 8} className="teleEt">{p.tc.k === "v" ? `${t("Velocità")} (${etV(unita)})` : tr(p.tc.nome)}</text>
              {cx != null && (
                <text x={W - DX} y={p.top - 7} textAnchor="end" className="teleVal">
                  {p.tc.k === "delta" ? fmtV("delta", tempoA(sel, cursore) - tempoA(rif, cursore)) : <>
                    <tspan className="teleValPtSel">● </tspan><tspan>{valDi(p.tc.k, sel)}</tspan>
                    {rif && <><tspan className="teleValPtRif" dx="14">● </tspan><tspan className="teleValRif">{valDi(p.tc.k, rif)}</tspan></>}
                  </>}
                </text>
              )}
              <rect x={SX} y={p.top} width={L} height={p.h} className="teleFondo" />
              {p.scalaV.map((v) => (
                <g key={v}>
                  <line x1={SX} x2={W - DX} y1={p.y(v)} y2={p.y(v)} className={v === 0 && (p.tc.k === "delta" || p.tc.k === "sterzo") ? "teleZero" : "teleGriglia"} />
                  <text x={SX - 6} y={p.y(v) + 4} textAnchor="end" className="teleScala">{p.tc.k === "marcia" && v === 0 ? "N" : fmtScala(p.tc.k, v, p.passo)}</text>
                </g>
              ))}
              <line x1={SX} x2={SX} y1={p.top} y2={p.top + p.h} className="teleAsse" />
              {p.area && <path d={p.area} className="teleAreaSel" />}
              {p.tc.k === "freno" && p.abs && <path d={p.abs} className="teleAbsArea" />}
              {p.tc.k === "gas" && p.tcd && <path d={p.tcd} className="teleTcArea" />}
              {p.d2 && <path d={p.d2} className="teleRif" />}
              <path d={p.d1} className={p.tc.k === "delta" ? "teleDelta" : "teleSel"} />
              {p.tc.k === "v" && p.abs && <path d={p.abs} className="teleAbsLinea" />}
              {p.tc.k === "v" && p.tcd && <path d={p.tcd} className="teleTcLinea" />}
            </g>
          ))}
          {(() => {
            // le etichette che si toccherebbero (curve vicine, schermo stretto) si saltano
            let fine = -1e9;
            return curve.map((c) => {
              const m = base.m[c.minimo]; if (m < da || m > a) return null;
              const et = etCurva(c), w = et.length * 7.5, cx0 = x(m);
              if (cx0 - w / 2 < fine + 4) return null;
              fine = cx0 + w / 2;
              return <text key={c.numero} x={cx0} y={H - 5} textAnchor="middle" className="teleEtCurva">{et}</text>;
            });
          })()}
          {area && <rect x={Math.min(x(area[0]), x(area[1]))} width={Math.abs(x(area[1]) - x(area[0]))} y={TESTA - 4} height={H - PIEDE - TESTA + 6} className="teleArea" />}
          {cx != null && !area && <line x1={cx} x2={cx} y1={TESTA - 4} y2={H - PIEDE + 2} className="teleCursore" />}
        </svg>
      )}
    </div>
  );
}

// barra sopra le tracce: tratto ingrandito, selezione col dito, colori, schermo intero
function BarraTracce({ zoom, setZoom, seleziona, setSeleziona, colori, scegli, etSel, etRif, pieno, apri, chiudi, children = anyOf(null) }) {
  const dito = puntatoreDito();
  return (
    <div className="teleBarra">
      {children}
      {zoom && <button type="button" className="teleBtn teleBtnOn" onClick={() => setZoom(null)}>{metri(zoom[0])} – {metri(zoom[1])} ✕</button>}
      {dito && <button type="button" className={"teleBtn" + (seleziona ? " teleBtnOn" : "")} aria-pressed={seleziona} onClick={() => setSeleziona(!seleziona)}>{seleziona ? t("Trascina sulle tracce…") : t("Seleziona tratto")}</button>}
      <SceltaColori colori={colori} scegli={scegli} etSel={etSel} etRif={etRif} />
      {pieno && dito && window.innerWidth < window.innerHeight && <span className="nota" style={{ margin: 0 }}>{t("Gira il telefono in orizzontale per vedere meglio.")}</span>}
      <button type="button" className="teleBtn" onClick={pieno ? chiudi : apri}>{pieno ? t("Esci dallo schermo intero") : t("Schermo intero")}</button>
    </div>
  );
}
const notaTracce = () => puntatoreDito()
  ? t("Tocca o trascina sulle tracce per leggere i valori. Per ingrandire un tratto premi «Seleziona tratto» e trascina.")
  : t("Passa il mouse sulle tracce per leggere i valori; tieni premuto e trascina per ingrandire un tratto.");

// Geometria della pista: nord in alto, unità della mappa con il lato lungo a
// 920 più 40 di margine. Serve sia alla mappa piccola sia a quella ingrandita.
const geoPista = (sel, rif) => {
  const fr = rif && rif.lat.some((v) => v !== 0) ? rif : sel;
  if (!fr.lat.some((v) => v !== 0) || !sel.lat.some((v) => v !== 0)) return null;
  const lat0 = fr.lat.reduce((s, v) => s + v, 0) / fr.lat.length, k = Math.cos(lat0 * Math.PI / 180);
  let x0 = 1e9, x1 = -1e9, yA = 1e9, yB = -1e9;
  for (let i = 0; i < fr.lat.length; i++) {
    const px = fr.lon[i] * k, py = fr.lat[i];
    if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < yA) yA = py; if (py > yB) yB = py;
  }
  const sc = 920 / Math.max(x1 - x0, yB - yA || 1e-9);
  const W = (x1 - x0) * sc + 80, H = (yB - yA) * sc + 80;
  const P = (g, i) => [40 + (g.lon[i] * k - x0) * sc, 40 + (yB - g.lat[i]) * sc];
  const f1 = (v) => v.toFixed(1);
  const linea = (g, i0 = 0, i1 = g.m.length - 1) => {
    let d = "";
    for (let i = i0; i <= i1; i++) { const [a, b] = P(g, i); d += `${d ? "L" : "M"}${f1(a)} ${f1(b)}`; }
    return d;
  };
  // tratti in cui un segnale è acceso (ABS, TC, tratto ingrandito)
  const tratti = (g, f) => {
    if (!f) return ""; let d = "";
    const n = g.m.length;
    for (let i = 0; i < n; i++) {
      if (!f(i)) continue;
      if (i === 0 || !f(i - 1)) { const [a, b] = P(g, Math.max(0, i - 1)); d += `M${f1(a)} ${f1(b)}`; }
      const [a, b] = P(g, i); d += `L${f1(a)} ${f1(b)}`;
      if (i === n - 1 || !f(i + 1)) { const [c, e] = P(g, Math.min(n - 1, i + 1)); d += `L${f1(c)} ${f1(e)}`; }
    }
    return d;
  };
  return { W, H, P, linea, tratti, mpu: 111320 / sc / 1 };
};

// La pista disegnata: asfalto, giro a confronto tratteggiato, giro scelto,
// ABS e TC, tratto ingrandito, curve e posizione delle auto.
function PistaSvg({ geo, linee, sel, rif, curve, base, cursore, curva, px, vb, w, h, etichette = true, onPointerDown = anyOf(undefined), onPointerMove = anyOf(undefined), onPointerUp = anyOf(undefined) }) {
  const u = 1 / px; // unità della mappa per un pixel
  const i = cursore != null ? idxA(sel, cursore) : null;
  const pa = i != null ? geo.P(sel, i) : null;
  const pb = i != null && rif && rif.lat.some((v) => v !== 0) ? geo.P(rif, idxA(rif, cursore)) : null;
  return (
    <svg width={w} height={h} viewBox={vb} preserveAspectRatio="xMidYMid meet" role="img" aria-label={t("Mappa della pista")}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
      style={{ display: "block", touchAction: onPointerDown ? "none" : "auto" }}>
      <path d={linee.fondo} className="teleAsfalto" style={{ strokeWidth: Math.max(13 / geo.mpu, 7 * u) }} />
      {linee.rif && <path d={linee.rif} className="teleRif teleMappaRif" vectorEffect="non-scaling-stroke" />}
      <path d={linee.sel} className={linee.zona ? "teleTenue" : "teleSel"} vectorEffect="non-scaling-stroke" />
      {linee.zona && <path d={linee.zona} className="teleSel teleSpesso" vectorEffect="non-scaling-stroke" />}
      {linee.abs && <path d={linee.abs} className="teleAbsLinea teleMappaSeg" vectorEffect="non-scaling-stroke" />}
      {linee.tc && <path d={linee.tc} className="teleTcLinea teleMappaSeg" vectorEffect="non-scaling-stroke" />}
      {etichette && curve.map((c) => {
        const [a, b] = geo.P(sel, idxA(sel, base.m[c.minimo]));
        const et = String(c.et ?? c.numero), lw = Math.max(18, et.length * 6.5 + 8) * u, lh = 18 * u;
        const dx = a > geo.W * .8 ? -lw / 2 - 8 * u : a < geo.W * .2 ? lw / 2 + 8 * u : 0;
        return (
          <g key={c.numero}>
            <rect x={a + dx - lw / 2} y={b - lh / 2 - (dx ? 0 : 14 * u)} width={lw} height={lh} rx={lh / 2} className="teleCurvaPt" data-on={curva?.numero === c.numero ? "1" : "0"} vectorEffect="non-scaling-stroke" />
            <text x={a + dx} y={b + 3.7 * u - (dx ? 0 : 14 * u)} textAnchor="middle" className="teleCurvaN" style={{ fontSize: 10.5 * u }}>{et}</text>
          </g>
        );
      })}
      {pb && <circle cx={pb[0]} cy={pb[1]} r={5 * u} className="teleCursPtRif" vectorEffect="non-scaling-stroke" />}
      {pa && <circle cx={pa[0]} cy={pa[1]} r={6.5 * u} className="teleCursPt" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

// le linee pesanti si calcolano una volta per giro, non a ogni movimento del cursore
function useLineePista(geo, sel, rif, tratto, vediAbs, vediTc) {
  const fissi = useMemo(() => geo ? {
    fondo: geo.linea(rif && rif.lat.some((v) => v !== 0) ? rif : sel),
    sel: geo.linea(sel),
    rif: rif && rif.lat.some((v) => v !== 0) ? geo.linea(rif) : "",
    abs: sel.abs?.some((v) => v) ? geo.tratti(sel, (i) => sel.abs[i]) : "",
    tc: sel.tc?.some((v) => v) ? geo.tratti(sel, (i) => sel.tc[i]) : "",
  } : null, [geo, sel, rif]);
  const t0 = tratto ? idxA(sel, tratto[0]) : 0, t1 = tratto ? idxA(sel, tratto[1]) : 0;
  const zona = useMemo(() => geo && tratto ? geo.linea(sel, t0, t1) : "", [geo, sel, t0, t1, !!tratto]);
  if (!fissi) return null;
  return { ...fissi, abs: vediAbs ? fissi.abs : "", tc: vediTc ? fissi.tc : "", zona };
}

// Vento: la freccia punta dove va il vento (soffia DA ventoDa). Sotto, il vento
// rispetto all'auto nel punto del cursore: contro, a favore o di lato.
function VentoPista({ c, sel, cursore, unita, breve = false }) {
  if (!c || c.ventoKmh == null || c.ventoDa == null) return null;
  const kmh = c.ventoKmh, u = fattoreV(unita);
  let qui = "";
  if (cursore != null && Array.isArray(sel.rotta) && sel.rotta.some((v) => v !== 0) && kmh >= 1) {
    const rotta = sel.rotta[idxA(sel, cursore)];
    const rel = ((c.ventoDa - rotta) % 360 + 540) % 360 - 180;
    const lungo = kmh * Math.cos(rel * Math.PI / 180), lato = kmh * Math.sin(rel * Math.PI / 180);
    const v = (x) => `${Math.round(Math.abs(x) * u)} ${etV(unita)}`;
    qui = Math.abs(lungo) >= Math.abs(lato) ? (lungo > 0 ? t("qui: contro {0}", v(lungo)) : t("qui: a favore {0}", v(lungo)))
      : lato > 0 ? t("qui: laterale da destra {0}", v(lato)) : t("qui: laterale da sinistra {0}", v(lato));
  }
  return (
    <div className="teleVento" title={t("Vento")}>
      <svg width="34" height="34" viewBox="-17 -17 34 34" aria-hidden="true">
        <circle r="15.5" className="teleVentoCerchio" />
        <text y="-8.5" textAnchor="middle" className="teleVentoN">N</text>
        {kmh >= 1 && <g style={{ transform: `rotate(${(c.ventoDa + 180) % 360}deg)` }}><path d="M0 9V-6M-4.5 -1.5L0 -7L4.5 -1.5" className="teleVentoFreccia" /></g>}
      </svg>
      <div>
        <b>{breve ? `${Math.round(kmh * u)} ${etV(unita)}` : `${t("Vento")} ${Math.round(kmh * u)} ${etV(unita)}`}</b>
        <span>{kmh < 1 ? t("calmo") : t("da {0}", daDove(c.ventoDa))}</span>
        {qui && !breve && <span className="teleVentoQui">{qui}</span>}
      </div>
    </div>
  );
}

function MappaGiro({ sel, rif, curve, base, cursore, curva, tratto = anyOf(null), vediAbs = false, vediTc = false, vento = anyOf(null), unita = "kmh", onIngrandisci = anyOf(null) }) {
  const [ref, W] = useLarghezza();
  const geo = useMemo(() => geoPista(sel, rif), [sel, rif]);
  const linee = useLineePista(geo, sel, rif, tratto, vediAbs, vediTc);
  if (!geo || !linee) return null;
  const piccola = W > 0 && W < 200;
  const Hm = W > 0 ? Math.min(W * geo.H / geo.W, piccola ? W * 1.5 : Math.max(260, W * 1.25)) : 0;
  const px = W > 0 ? Math.min(W / geo.W, Hm / geo.H) : 1;
  return (
    <div className="teleMappaBox">
      <div ref={ref} className="teleMappa">
        {W > 0 && <PistaSvg geo={geo} linee={linee} sel={sel} rif={rif} curve={curve} base={base} cursore={cursore} curva={curva}
          px={px} vb={`0 0 ${geo.W.toFixed(1)} ${geo.H.toFixed(1)}`} w={W} h={Hm} etichette={!piccola} />}
        {onIngrandisci && <button type="button" className="teleIngrandisci" onClick={onIngrandisci} aria-label={t("Ingrandisci la mappa")}>{piccola ? "⤢" : <>⤢ {t("Ingrandisci")}</>}</button>}
      </div>
      <VentoPista c={vento} sel={sel} cursore={cursore} unita={unita} breve={piccola} />
    </div>
  );
}

function useDimensioni() {
  const ref = useRef(anyOf(null));
  const [d, setD] = useState([0, 0]);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setD([el.clientWidth, el.clientHeight])); ro.observe(el); setD([el.clientWidth, el.clientHeight]);
    return () => ro.disconnect();
  }, []);
  return [ref, d[0], d[1]] as const;
}

// Mappa ingrandita a tutto schermo: zoom fino a 32×, trascina per spostarti,
// «Segui l'auto» la tiene al centro, «Riproduci» fa correre il giro a tempo reale.
function MappaGrande({ sel, rif, curve, base, cursore, setCursore, curva, tratto, vediAbs, vediTc, vento, unita, etSel, etRif, chiudi }) {
  const [ref, W, H] = useDimensioni();
  const geo = useMemo(() => geoPista(sel, rif), [sel, rif]);
  const linee = useLineePista(geo, sel, rif, tratto, vediAbs, vediTc);
  const [zoom, setZoom] = useState(4);
  const [segui, setSegui] = useState(true);
  const [centro, setCentro] = useState(anyOf(null));
  const [gioca, setGioca] = useState(false);
  const trasc = useRef(anyOf(null));
  const vbRef = useRef(anyOf(null));
  const m = cursore ?? sel.m[0];
  useEffect(() => {
    if (!gioca) return;
    let raf = 0, prima = performance.now(), i = idxA(sel, m), tt = sel.t[i];
    const passo = (ora) => {
      tt += (ora - prima) / 1000; prima = ora;
      while (i < sel.m.length - 1 && sel.t[i] < tt) i++;
      if (i >= sel.m.length - 1) { i = 0; tt = sel.t[0]; }
      setCursore(sel.m[i]);
      raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [gioca]);
  useEffect(() => {
    const tasto = (e) => { if (e.key === "Escape") chiudi(); };
    const prima = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", tasto);
    return () => { document.body.style.overflow = prima; window.removeEventListener("keydown", tasto); };
  }, []);
  if (!geo || !linee) return null;
  const i = idxA(sel, m), pa = geo.P(sel, i);
  const vw = geo.W / zoom, vh = geo.H / zoom;
  const [cx, cy] = zoom === 1 ? [geo.W / 2, geo.H / 2] : segui || !centro ? pa : centro;
  vbRef.current = { cx, cy, u: W > 0 && H > 0 ? Math.max(vw / W, vh / H) : 1 };
  const px = W > 0 && H > 0 ? Math.min(W / vw, H / vh) : 1;
  const giu = (e) => {
    const v = vbRef.current; if (!v) return;
    trasc.current = { x: e.clientX, y: e.clientY, cx: v.cx, cy: v.cy, u: v.u };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* niente */ }
  };
  const muovi = (e) => {
    const tq = trasc.current; if (!tq || zoom === 1) return;
    const dx = (e.clientX - tq.x) * tq.u, dy = (e.clientY - tq.y) * tq.u;
    if (Math.abs(e.clientX - tq.x) + Math.abs(e.clientY - tq.y) < 3) return;
    setSegui(false); setCentro([tq.cx - dx, tq.cy - dy]);
  };
  const su = () => { trasc.current = null; };
  const cambiaZoom = (z) => { setZoom(Math.max(1, Math.min(32, z))); if (z <= 1) setSegui(true); };
  return (
    <div className="teleMappaGrande" role="dialog" aria-modal="true" aria-label={t("Mappa ingrandita")}>
      <div className="teleMGTesta">
        <b>{t("Mappa ingrandita")}</b>
        <button type="button" className="teleBtn" onClick={chiudi}>✕ {t("Chiudi")}</button>
      </div>
      <div ref={ref} className="teleMGArea">
        {W > 0 && H > 0 && <PistaSvg geo={geo} linee={linee} sel={sel} rif={rif} curve={curve} base={base} cursore={m} curva={curva}
          px={px} vb={`${(cx - vw / 2).toFixed(1)} ${(cy - vh / 2).toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`} w={W} h={H}
          onPointerDown={giu} onPointerMove={muovi} onPointerUp={su} />}
        <div className="teleMGZoom">
          <button type="button" className="teleBtn" onClick={() => cambiaZoom(zoom / 2)} disabled={zoom <= 1} aria-label={t("Riduci")}>−</button>
          <span className="mn">{zoom}×</span>
          <button type="button" className="teleBtn" onClick={() => cambiaZoom(zoom * 2)} disabled={zoom >= 32} aria-label={t("Ingrandisci")}>+</button>
          {zoom > 1 && <button type="button" className={"teleBtn" + (segui ? " teleBtnOn" : "")} aria-pressed={segui} onClick={() => setSegui(true)}>{t("Segui l'auto")}</button>}
        </div>
        <div className="teleMGLettura">
          <LetturaGiro sel={sel} rif={rif} base={base} curve={curve} m={m} unita={unita} etSel={etSel} etRif={etRif} compatta />
          <VentoPista c={vento} sel={sel} cursore={m} unita={unita} />
        </div>
      </div>
      <div className="teleMGPiede">
        <button type="button" className={"teleBtn" + (gioca ? " teleBtnOn" : "")} onClick={() => setGioca(!gioca)}>{gioca ? `❚❚ ${t("Pausa")}` : `▶ ${t("Riproduci")}`}</button>
        <input type="range" min={0} max={sel.m.length - 1} value={i} aria-label={t("Posizione nel giro")}
          onChange={(e) => { setGioca(false); setCursore(sel.m[Number(e.target.value)]); }} />
        <span className="mn teleMGMetri">{metri(sel.m[i])}</span>
      </div>
    </div>
  );
}

// Lettura dei valori nel punto del cursore: dove sei, velocità, marcia, delta,
// gas e freno, e le spie di ABS e TC.
function LetturaGiro({ sel, rif, base, curve, m, unita, etSel, etRif, compatta = false }) {
  const i = idxA(sel, m), j = rif ? idxA(rif, m) : null;
  const zona = curve.find((c) => m >= base.m[c.da] && m <= base.m[c.a]);
  const dove = zona ? `${etCurva(zona)}${zona.nome ? ` · ${zona.nome}` : ""}` : t("Rettilineo");
  const d = rif ? tempoA(sel, m) - tempoA(rif, m) : null;
  const gas = Math.round(sel.gas[i]), fr = Math.round(sel.freno[i]);
  const absOn = !!sel.abs?.[i], tcOn = !!sel.tc?.[i];
  const barra = (v, vr, cl) => (
    <span className="teleLBarra"><i className={cl} style={{ width: `${Math.max(0, Math.min(100, v))}%` }} />{vr != null && <i className="teleLBarraRif" style={{ left: `${Math.max(0, Math.min(100, vr))}%` }} />}</span>
  );
  return (
    <div className={"teleLettura" + (compatta ? " teleLetturaPiccola" : "")}>
      <div className="teleLDove"><b>{dove}</b><span className="mn">{metri(sel.m[i])}</span></div>
      <div className="teleLVel">
        <span className="mn"><b>{Math.round(sel.v[i] * fattoreV(unita))}</b> <small>{etV(unita)}</small></span>
        {j != null && <span className="mn teleLRif" title={etRif}><i className="teleTrRif" />{Math.round(rif.v[j] * fattoreV(unita))} {etV(unita)}</span>}
      </div>
      <div className="teleLCelle">
        <div><small>{t("Marcia")}</small><b className="mn">{fmtV("marcia", marciaA(sel, i))}</b></div>
        {d != null && <div><small>{t("Delta")}</small><b className="mn" data-delta={d > .0005 ? "perde" : d < -.0005 ? "guadagna" : "pari"}>{segno(d, 3)} s</b></div>}
      </div>
      <div className="teleLPedali">
        <div><small>{t("Gas")}</small>{barra(gas, j != null ? rif.gas[j] : null, "teleLGas")}<b className="mn">{gas}%</b></div>
        <div><small>{t("Freno")}</small>{barra(fr, j != null ? rif.freno[j] : null, "teleLFreno")}<b className="mn">{fr}%</b></div>
      </div>
      <div className="teleLSpie">
        <span className="teleSpia" data-tipo="abs" data-on={absOn ? "1" : "0"}>ABS</span>
        {Array.isArray(sel.tc) && <span className="teleSpia" data-tipo="tc" data-on={tcOn ? "1" : "0"} title={t("TC stimato dallo slittamento delle ruote posteriori")}>TC</span>}
      </div>
    </div>
  );
}

function PuntiCurva({ c, sel, rif, base, etSel, etRif, unita = "kmh" }) {
  const cs = curvaSu(c, base, sel), ps = punti(sel, cs);
  const cr = rif ? curvaSu(c, base, rif) : null, pr = rif ? punti(rif, cr) : null;
  const tempoIn = (g, cc) => tempoA(g, g.m[cc.a]) - tempoA(g, g.m[cc.da]);
  const righe = anyOf([]);
  const pos = (g, i) => i == null || i < 0 ? null : g.m[i];
  const vel = (g, i) => i == null || i < 0 ? null : g.v[i];
  const diffM = (a, b) => a == null || b == null ? "" : Math.abs(a - b) < 2 ? t("stesso punto") : a < b ? t("{0} prima", metri(b - a)) : t("{0} dopo", metri(a - b));
  const diffN = (a, b, u, d = 0) => a == null || b == null ? "" : `${segno(a - b, d)} ${u}`;
  const cella = (m, v) => m == null ? "—" : v == null ? metri(m) : <>{metri(m)}<small>{velU(v, unita)}</small></>;
  righe.push([t("Punto di frenata"), ps.frenata != null ? cella(pos(sel, ps.frenata), vel(sel, ps.frenata)) : ps.alzata ? t("solo alzata") : "—",
    pr ? (pr.frenata != null ? cella(pos(rif, pr.frenata), vel(rif, pr.frenata)) : pr.alzata ? t("solo alzata") : "—") : null,
    pr ? diffM(pos(sel, ps.frenata), pos(rif, pr.frenata)) : ""]);
  righe.push([t("Picco di frenata"), ps.piccoVal != null ? `${Math.round(ps.piccoVal)}%` : "—", pr ? (pr.piccoVal != null ? `${Math.round(pr.piccoVal)}%` : "—") : null,
    pr ? diffN(ps.piccoVal, pr.piccoVal, t("punti")) : ""]);
  righe.push([t("Tempo di attacco"), ps.attacco != null ? `${segno(ps.attacco, 2).replace(/^[+±]/, "")} s` : "—", pr ? (pr.attacco != null ? `${segno(pr.attacco, 2).replace(/^[+±]/, "")} s` : "—") : null,
    pr ? diffN(ps.attacco, pr.attacco, "s", 2) : ""]);
  righe.push([t("Velocità minima"), cella(pos(sel, ps.minima), vel(sel, ps.minima)), pr ? cella(pos(rif, pr.minima), vel(rif, pr.minima)) : null,
    pr ? diffN(Math.round(vel(sel, ps.minima) * fattoreV(unita)), Math.round(vel(rif, pr.minima) * fattoreV(unita)), etV(unita)) : ""]);
  righe.push([t("Riapertura gas"), cella(pos(sel, ps.riapertura), vel(sel, ps.riapertura)), pr ? cella(pos(rif, pr.riapertura), vel(rif, pr.riapertura)) : null,
    pr ? diffM(pos(sel, ps.riapertura), pos(rif, pr.riapertura)) : ""]);
  righe.push([t("Gas al 100%"), cella(pos(sel, ps.uscita), vel(sel, ps.uscita)), pr ? cella(pos(rif, pr.uscita), vel(rif, pr.uscita)) : null,
    pr ? diffM(pos(sel, ps.uscita), pos(rif, pr.uscita)) : ""]);
  const ts = tempoIn(sel, cs), trf = cr ? tempoIn(rif, cr) : 0;
  return (
    <div className="blocco teleTab">
      <table>
        <thead><tr><th>{t("Curva {0}", c.et ?? c.numero)}{c.nome ? <small className="teleNomeCurva">{c.nome}</small> : null}</th><th><i className="teleTrSel" />{etSel}</th>{rif && <th><i className="teleTrRif" />{etRif}</th>}{rif && <th>{t("Differenza")}</th>}</tr></thead>
        <tbody>
          {righe.map((r) => <tr key={r[0]}><th>{r[0]}</th><td className="mn">{r[1]}</td>{rif && <td className="mn">{r[2]}</td>}{rif && <td className="mn nn">{r[3]}</td>}</tr>)}
          <tr className="teleTot"><th>{t("Tempo nella curva")}</th><td className="mn">{segno(ts, 3).replace(/^[+±]/, "")} s</td>{rif && <td className="mn">{segno(trf, 3).replace(/^[+±]/, "")} s</td>}
            {rif && <td className="mn" data-delta={ts - trf > .0005 ? "perde" : ts - trf < -.0005 ? "guadagna" : "pari"}>{segno(ts - trf, 3)} s</td>}</tr>
        </tbody>
      </table>
      <p className="nota">{t("Le zone delle curve vengono dal giro di confronto: i due giri si misurano sugli stessi metri. Frenata: freno sopra il 3%. Riapertura: gas sopra il 3%.")}</p>
    </div>
  );
}

/* ── Schede Guida e Assetto ─────────────────────────────────────────── */
const SOSP = [
  { k: "s0", nome: "Sospensione ant. sx (mm)", h: 90 }, { k: "s1", nome: "Sospensione ant. dx (mm)", h: 90 },
  { k: "s2", nome: "Sospensione post. sx (mm)", h: 90 }, { k: "s3", nome: "Sospensione post. dx (mm)", h: 90 },
];
const ALTEZZA = [
  { k: "h0", nome: "Altezza da terra ant. sx (mm)", h: 90 }, { k: "h1", nome: "Altezza da terra ant. dx (mm)", h: 90 },
  { k: "h2", nome: "Altezza da terra post. sx (mm)", h: 90 }, { k: "h3", nome: "Altezza da terra post. dx (mm)", h: 90 },
];
const haDati = (g, k) => !!g && Array.isArray(g[k]) && g[k].some((v) => v !== 0);
const gFmt = (x) => `${(Math.round(x * 100) / 100).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} g`;
const secFmt = (x) => `${x.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} s`;

// Cerchio dell'aderenza: ogni punto è un istante del tratto scelto.
// In alto accelera, in basso frena, ai lati curva. Il bordo è il massimo raggiunto.
function CerchioAderenza({ sel, rif, da, a, etSel, etRif }) {
  const [ref, W] = useLarghezza();
  const punti = (g) => {
    if (!g) return [];
    const i0 = idxA(g, da), i1 = idxA(g, a), salto = Math.max(1, Math.floor((i1 - i0) / 1500)), o = anyOf([]);
    for (let i = i0; i <= i1; i += salto) o.push([g.gLat[i], g.gLon[i]]);
    return o;
  };
  const ps = punti(sel), pr = punti(rif);
  // valore "quasi massimo": scarta il 3% più alto (colpi dei cordoli, non aderenza vera)
  const quasiMax = (v) => { if (!v.length) return 0; const o = [...v].sort((x, y) => x - y); return o[Math.floor((o.length - 1) * .97)]; };
  // bordo: il raggio quasi massimo in 36 direzioni
  const bordo = (p) => {
    const r = Array.from({ length: 36 }, () => anyOf([0]).slice(1));
    for (const [x, y] of p) { const k = Math.floor(((Math.atan2(y, x) + Math.PI) / (2 * Math.PI)) * 36) % 36; r[k].push(Math.hypot(x, y)); }
    const q = r.map(quasiMax);
    return q.map((v, k) => (q[(k + 35) % 36] + 2 * v + q[(k + 1) % 36]) / 4);
  };
  const bs = bordo(ps), br = rif ? bordo(pr) : null;
  const gMax = Math.max(1, ...bs, ...(br || [0]));
  const lim = Math.ceil(gMax * 2) / 2;
  const S = Math.min(W, 460), c = S / 2, sc = (c - 26) / lim;
  const P = (x, y) => [c + x * sc, c - y * sc];
  const poli = (r) => r.map((v, k) => { const ang = (k + .5) / 36 * 2 * Math.PI - Math.PI; const [x, y] = P(Math.cos(ang) * v, Math.sin(ang) * v); return `${k ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`; }).join("") + "Z";
  const stat = (p) => ({
    lat: quasiMax(p.map((q) => Math.abs(q[0]))), fr: quasiMax(p.map((q) => -q[1])), acc: quasiMax(p.map((q) => q[1])),
    curva: (() => { const x = p.filter((q) => Math.hypot(q[0], q[1]) > .5); return x.length ? x.reduce((s, q) => s + Math.hypot(q[0], q[1]), 0) / x.length : 0; })(),
  });
  const ss = stat(ps), sr = rif ? stat(pr) : null;
  const righe = [["Massimo in curva", "lat"], ["Massimo in frenata", "fr"], ["Massimo in accelerazione", "acc"], ["Media quando lavora", "curva"]];
  const cerchi = anyOf([0]).slice(1); for (let g = .5; g <= lim + 1e-9; g += .5) cerchi.push(g);
  return (
    <div className="teleGuidaBox">
      <h3>{t("Cerchio dell'aderenza")}</h3>
      <p className="nota">{t("Ogni punto è un istante del tratto scelto: in alto accelera, in basso frena, ai lati curva. La linea è il bordo: più è largo, più aderenza usa la guida. I colpi sui cordoli sono esclusi dai massimi.")}</p>
      <div className="teleCerchio">
        <div ref={ref} style={{ flex: "1 1 280px", minWidth: 0, maxWidth: 460 }}>
          {W > 0 && (
            <svg width={S} height={S} role="img" aria-label={t("Cerchio dell'aderenza")}>
              {cerchi.map((g) => <circle key={g} cx={c} cy={c} r={g * sc} className={Math.abs(g % 1) < 1e-9 ? "teleGriglia teleGrigliaForte" : "teleGriglia"} fill="none" />)}
              <line x1={c - lim * sc} x2={c + lim * sc} y1={c} y2={c} className="teleGriglia" />
              <line x1={c} x2={c} y1={c - lim * sc} y2={c + lim * sc} className="teleGriglia" />
              {cerchi.filter((g) => Math.abs(g % 1) < 1e-9).map((g) => <text key={g} x={c + g * sc * .71 + 4} y={c - g * sc * .71 - 4} className="teleScala">{`${g} g`}</text>)}
              <text x={c} y={14} textAnchor="middle" className="teleEt">{t("Accelera")}</text>
              <text x={c} y={S - 4} textAnchor="middle" className="teleEt">{t("Frena")}</text>
              {pr.map((q, i) => { const [x, y] = P(q[0], q[1]); return <circle key={`r${i}`} cx={x} cy={y} r={1.4} className="telePuntoRif" />; })}
              {ps.map((q, i) => { const [x, y] = P(q[0], q[1]); return <circle key={`s${i}`} cx={x} cy={y} r={1.4} className="telePuntoSel" />; })}
              {br && <path d={poli(br)} className="teleRif" />}
              <path d={poli(bs)} className="teleSel" />
            </svg>
          )}
        </div>
        <table className="teleMini">
          <thead><tr><th /><th><i className="teleTrSel" />{etSel}</th>{sr && <th><i className="teleTrRif" />{etRif}</th>}</tr></thead>
          <tbody>
            {righe.map(([n, k]) => <tr key={k}><th>{t(n)}</th><td className="mn">{gFmt(ss[k])}</td>{sr && <td className="mn">{gFmt(sr[k])}</td>}</tr>)}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Forma della frenata in ogni curva: pressione sul pedale dal primo tocco del freno
function FormaFrenata({ sel, rif, base, curve }) {
  const forma = (g, c) => {
    const cc = curvaSu(c, base, g), p = punti(g, cc);
    if (p.frenata == null) return null;
    const t0 = g.t[p.frenata], o = anyOf([]);
    let picco = [0, 0];
    for (let i = p.frenata; i <= cc.a && g.t[i] - t0 <= 4; i++) {
      const x = g.t[i] - t0; o.push([x, g.freno[i]]);
      if (g.freno[i] > picco[1]) picco = [x, g.freno[i]];
      if (i > p.frenata + 5 && g.freno[i] < 1 && g.freno[i - 1] < 1) break;
    }
    return { o, picco, durata: o.length ? o[o.length - 1][0] : 0 };
  };
  const carte = curve.map((c) => ({ c, s: forma(sel, c), r: rif ? forma(rif, c) : null })).filter((x) => x.s || x.r);
  if (!carte.length) return null;
  const Wc = 240, Hc = 110, M = 6;
  return (
    <div className="teleGuidaBox">
      <h3>{t("Forma della frenata")}</h3>
      <p className="nota">{t("Pressione sul pedale dal momento in cui si comincia a frenare, curva per curva. Il pallino è il picco.")}</p>
      <div className="teleFrenate">
        {carte.map(({ c, s, r }) => {
          const tMax = Math.max(1, s?.durata || 0, r?.durata || 0);
          const X = (x) => M + (x / tMax) * (Wc - 2 * M), Y = (y) => Hc - M - (y / 100) * (Hc - 2 * M);
          const path = (f) => f.o.map((q, i) => `${i ? "L" : "M"}${X(q[0]).toFixed(1)},${Y(q[1]).toFixed(1)}`).join("");
          return (
            <div key={c.numero} className="teleFrenata">
              <div className="teleFrenataTesta"><b>{etCurva(c)}</b>{c.nome ? <span className="nn"> {c.nome}</span> : null}</div>
              <svg viewBox={`0 0 ${Wc} ${Hc}`} width="100%" role="img" aria-label={t("Forma della frenata")}>
                {[0, 50, 100].map((y) => <line key={y} x1={M} x2={Wc - M} y1={Y(y)} y2={Y(y)} className="teleGriglia" />)}
                {r && <path d={path(r)} className="teleRif" />}
                {s && <path d={path(s)} className="teleSel" />}
                {r && <circle cx={X(r.picco[0])} cy={Y(r.picco[1])} r={3.5} className="telePiccoRif" />}
                {s && <circle cx={X(s.picco[0])} cy={Y(s.picco[1])} r={3.5} className="telePiccoSel" />}
              </svg>
              <div className="teleFrenataDati mn">
                <span><i className="teleTrSel" />{s ? `${Math.round(s.picco[1])}% · ${secFmt(s.durata)}` : t("solo alzata")}</span>
                {rif && <span><i className="teleTrRif" />{r ? `${Math.round(r.picco[1])}% · ${secFmt(r.durata)}` : t("solo alzata")}</span>}
              </div>
            </div>
          );
        })}
      </div>
      <p className="nota">{t("Sotto ogni curva: picco di pressione e durata della frenata.")}</p>
    </div>
  );
}

// Sforzo gomme stimato: forza totale (laterale e di frenata/trazione) per il tempo passato in curva
function SforzoGomme({ sel, rif, base, curve, etSel, etRif }) {
  const sforzo = (g, c) => {
    if (!g) return null;
    const cc = curvaSu(c, base, g); let s = 0;
    for (let i = cc.da + 1; i <= cc.a; i++) s += Math.hypot(g.gLat[i], g.gLon[i]) * Math.max(0, g.t[i] - g.t[i - 1]);
    return s;
  };
  const righe = curve.map((c) => ({ c, s: sforzo(sel, c), r: sforzo(rif, c) }));
  const max = Math.max(1e-6, ...righe.flatMap((x) => [x.s || 0, x.r || 0]));
  if (!righe.length || !haDati(sel, "gLat")) return null;
  return (
    <div className="teleGuidaBox">
      <h3>{t("Sforzo gomme stimato")}</h3>
      <p className="nota">{t("Quanta forza le gomme reggono in ogni curva (in curva, in frenata e in accelerazione) e per quanto tempo. Non è l'usura vera: 100 = la curva più dura.")}</p>
      <div className="teleBarre">
        {righe.map(({ c, s, r }) => (
          <div key={c.numero} className="teleBarraRiga">
            <b>{etCurva(c)}</b>
            <div>
              <span className="teleBarraSel" style={{ width: `${(s || 0) / max * 100}%` }} /><em className="mn">{Math.round((s || 0) / max * 100)}</em>
              {rif && <><span className="teleBarraRif" style={{ width: `${(r || 0) / max * 100}%` }} /><em className="mn">{Math.round((r || 0) / max * 100)}</em></>}
            </div>
          </div>
        ))}
      </div>
      <div className="teleLegenda"><span><i className="teleTrSel" />{etSel}</span>{rif && <span><i className="teleTrRif" />{etRif}</span>}</div>
    </div>
  );
}

// Costanza: tutti i giri della sessione e, curva per curva, migliore, media e scarto
function Costanza({ s, giri, base, curve, selN }) {
  const completi = giri.filter((g) => g.tempo != null && g.pronto);
  const [tutti, setTutti] = useState(anyOf({}));
  const chiavi = completi.map((g) => g.numero).join(",");
  useEffect(() => {
    let vivo = true;
    Promise.all(completi.map((g) => caricaGiro(s.id, g.numero).then((x) => [g.numero, x]).catch(() => null)))
      .then((r) => { if (vivo) setTutti(Object.fromEntries(r.filter(Boolean))); });
    return () => { vivo = false; };
  }, [s.id, chiavi]);
  const [ref, W] = useLarghezza();
  if (completi.length < 2) return null;
  const validi = completi.filter((g) => g.tipo === "valido");
  const migliore = [...(validi.length ? validi : completi)].sort((a, b) => a.tempo - b.tempo)[0];
  const tempoCurva = (g, c) => { const cc = curvaSu(c, base, g); return tempoA(g, g.m[cc.a]) - tempoA(g, g.m[cc.da]); };
  const perCurva = curve.map((c) => {
    const v = (validi.length ? validi : completi).map((g) => tutti[g.numero] ? [g.numero, tempoCurva(tutti[g.numero], c)] : null).filter(Boolean);
    if (!v.length) return null;
    const tt = v.map((x) => x[1]), best = v.reduce((a, b) => b[1] < a[1] ? b : a);
    return { c, best, media: tt.reduce((a, b) => a + b, 0) / tt.length, scarto: Math.max(...tt) - Math.min(...tt), n: v.length };
  }).filter(Boolean);
  const giroMig = tutti[migliore.numero];
  const ideale = giroMig && perCurva.length === curve.length ? migliore.tempo - perCurva.reduce((s0, x) => s0 + (tempoCurva(giroMig, x.c) - x.best[1]), 0) : null;
  const peggiore = perCurva.length ? perCurva.reduce((a, b) => b.scarto > a.scarto ? b : a) : null;
  // grafico dei tempi
  const H = 170, M = { s: 56, d: 10, su: 12, giu: 26 };
  const tt = completi.map((g) => g.tempo), tMin = Math.min(...tt, ideale ?? Infinity), tMax = Math.max(...tt);
  const passo = passoTondo(Math.max(.5, tMax - tMin), 4), y0 = Math.floor(tMin / passo) * passo, y1 = Math.ceil(tMax / passo) * passo;
  const X = (i) => M.s + (completi.length === 1 ? 0 : (i / (completi.length - 1)) * (W - M.s - M.d)), Y = (v) => M.su + (1 - (v - y0) / (y1 - y0 || 1)) * (H - M.su - M.giu);
  const scala = anyOf([0]).slice(1); for (let v = y0; v <= y1 + 1e-9; v += passo) scala.push(v);
  return (
    <div className="teleGuidaBox">
      <h3>{t("Costanza")}</h3>
      <p className="nota">{t("Tutti i giri completi di questa sessione. Il giro ideale somma le tue curve migliori tra i giri validi.")}</p>
      <div ref={ref}>
        {W > 0 && (
          <svg width={W} height={H} role="img" aria-label={t("Costanza")}>
            {scala.map((v) => <g key={v}><line x1={M.s} x2={W - M.d} y1={Y(v)} y2={Y(v)} className="teleGriglia" /><text x={M.s - 6} y={Y(v) + 4} textAnchor="end" className="teleScala">{fmtGiro(v)}</text></g>)}
            {ideale != null && <><line x1={M.s} x2={W - M.d} y1={Y(ideale)} y2={Y(ideale)} className="teleIdeale" /><text x={W - M.d} y={Y(ideale) - 5} textAnchor="end" className="teleScala">{t("ideale {0}", fmtGiro(ideale))}</text></>}
            <path d={completi.map((g, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(g.tempo).toFixed(1)}`).join("")} className="teleTenue" />
            {completi.map((g, i) => (
              <g key={g.numero}>
                <circle cx={X(i)} cy={Y(g.tempo)} r={g.numero === selN ? 6 : 4.5} className={g.tipo === "valido" ? "telePuntoGiro" : "telePuntoGiroNo"} data-mig={g.numero === migliore.numero ? "1" : "0"} />
                <text x={X(i)} y={H - 8} textAnchor="middle" className="teleScala">{`G${g.numero}`}</text>
              </g>
            ))}
          </svg>
        )}
      </div>
      <p className="nota" style={{ marginTop: 0 }}>{t("Pallino pieno: giro valido; vuoto: non valido. Verde: il migliore.")}</p>
      {perCurva.length > 0 && (
        <div className="teleMicroTab" style={{ maxHeight: "none" }}>
          <table>
            <thead><tr><th>{t("Curva")}</th><th>{t("Migliore")}</th><th>{t("Tempo medio")}</th><th>{t("Scarto")}</th></tr></thead>
            <tbody>
              {perCurva.map((x) => (
                <tr key={x.c.numero} data-su={x === peggiore ? "1" : "0"} style={{ cursor: "default" }}>
                  <th>{etCurva(x.c)}{x.c.nome ? <small>{x.c.nome}</small> : null}</th>
                  <td className="mn">{secFmt(x.best[1])}<small>{t("Giro {0}", x.best[0])}</small></td>
                  <td className="mn">{secFmt(x.media)}</td>
                  <td className="mn" data-delta={x === peggiore ? "perde" : "pari"}>{secFmt(x.scarto)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {peggiore && <p className="nota">{t("Scarto: differenza tra il giro più veloce e il più lento in quella curva. La curva in rosso è la meno costante: è lì che conviene lavorare.")}</p>}
    </div>
  );
}

// Gomme: temperature della superficie (interno, centro, esterno come si vedono dall'alto) e pressioni
const coloreGomma = (c) => {
  const q = Math.max(0, Math.min(1, (c - 40) / 70)); // 40 °C blu … 110 °C rosso
  const h = 220 - 220 * q;
  return `hsl(${h.toFixed(0)} 70% ${(38 + 6 * Math.sin(q * Math.PI)).toFixed(0)}%)`;
};
function GommeGiro({ sel, rif, etSel, etRif }) {
  const RUOTE = ["Anteriore sinistra", "Anteriore destra", "Posteriore sinistra", "Posteriore destra"];
  if (!sel?.gomme) return (
    <div className="teleGuidaBox">
      <h3>{t("Gomme")}</h3>
      <p className="nota">{t("Temperature e pressioni delle gomme arrivano dai giri registrati con l'app 0.4.0 o successiva. Aggiorna l'app sul PC e i prossimi giri le avranno.")}</p>
    </div>
  );
  const ruota = (g, k) => g?.gomme?.ruote?.[k];
  const celle = (r) => (
    <div className="teleGommaT">
      {r.tMax.map((c, i) => <span key={i} style={{ background: coloreGomma(c) }} className="mn">{Math.round(c)}°</span>)}
    </div>
  );
  return (
    <div className="teleGuidaBox">
      <h3>{t("Gomme")}</h3>
      <p className="nota">{t("Temperatura massima nel giro della superficie del battistrada, da sinistra a destra come la vedi dall'alto, e pressione a fine giro. In piccolo i valori a fine giro.")}</p>
      <div className="teleGomme">
        {RUOTE.map((n, k) => {
          const a = ruota(sel, k), b = ruota(rif, k);
          return (
            <div key={k} className="teleGomma">
              <b>{t(n)}</b>
              <div className="teleGommaRiga"><i className="teleTrSel" />{celle(a)}<span className="mn">{Math.round(a.p)} kPa</span></div>
              <small className="nn mn">{t("fine giro")} {a.t.map((c) => Math.round(c)).join(" · ")} °C</small>
              {b && <div className="teleGommaRiga"><i className="teleTrRif" />{celle(b)}<span className="mn">{Math.round(b.p)} kPa</span></div>}
            </div>
          );
        })}
      </div>
      <div className="teleLegenda"><span><i className="teleTrSel" />{etSel}</span>{rif?.gomme && <span><i className="teleTrRif" />{etRif}</span>}</div>
    </div>
  );
}

// Sospensioni: compressione massima e minima nel tratto, ruota per ruota
function RiassuntoSosp({ sel, rif, da, a, etSel, etRif }) {
  const ruote = ["Ant. sx", "Ant. dx", "Post. sx", "Post. dx"];
  const mm = (g, k) => {
    if (!haDati(g, k)) return null;
    const i0 = idxA(g, da), i1 = idxA(g, a); let mn = Infinity, mx = -Infinity;
    for (let i = i0; i <= i1; i++) { mn = Math.min(mn, g[k][i]); mx = Math.max(mx, g[k][i]); }
    return [mn, mx];
  };
  const f = (x) => x == null ? "—" : `${num1(x[1])} / ${num1(x[0])}`;
  return (
    <div className="teleMicroTab" style={{ maxHeight: "none", marginTop: 8 }}>
      <table>
        <thead><tr><th>{t("Sospensione")}</th><th><i className="teleTrSel" />{etSel}</th>{rif && <th><i className="teleTrRif" />{etRif}</th>}</tr></thead>
        <tbody>
          {ruote.map((n, k) => <tr key={k} style={{ cursor: "default" }}><th>{t(n)}</th><td className="mn">{f(mm(sel, `s${k}`))}</td>{rif && <td className="mn">{f(mm(rif, `s${k}`))}</td>}</tr>)}
          {haDati(sel, "h0") && <tr><th colSpan={rif ? 3 : 2} style={{ color: "var(--grigio2)", fontWeight: 500, fontSize: 12.5, paddingTop: 14 }}>{t("Altezza da terra minima")}</th></tr>}
          {haDati(sel, "h0") && ruote.map((n, k) => { const x = mm(sel, `h${k}`), y = mm(rif, `h${k}`); return <tr key={`h${k}`} style={{ cursor: "default" }}><th>{t(n)}</th><td className="mn">{x ? `${num1(x[0])} mm` : "—"}</td>{rif && <td className="mn">{y ? `${num1(y[0])} mm` : "—"}</td>}</tr>; })}
        </tbody>
      </table>
      <p className="nota">{t("Sospensione: compressione massima / minima in mm nel tratto scelto. Se una ruota arriva sempre allo stesso massimo, probabilmente tocca il fine corsa: lì l'auto perde aderenza. Un'altezza da terra vicina a zero vuol dire che il fondo tocca l'asfalto.")}</p>
    </div>
  );
}

// Microsettori: il giro diviso in tratti uguali (in metri). Per ogni tratto:
// tempo del giro scelto, del confronto, differenza e il migliore della sessione.
// La somma dei migliori dà il giro ideale. Tocca un tratto per ingrandirlo nelle tracce.
const MICRO_N = [10, 20, 30, 50];
// Settori di iRacing per le sessioni inviate con l'app 0.2 o prima, che non li mandavano
const SETTORI_PISTE = { 239: [0, .345492, .475864, .657524, .853068] };
// tratti del giro in metri: settori di iRacing ("ir") o n microsettori uguali
const trattiGiro = (modo, settori, lung) => modo === "ir" && settori
  ? settori.map((p, i) => ({ et: `S${i + 1}`, a: p * lung, b: i + 1 < settori.length ? settori[i + 1] * lung : lung }))
  : Array.from({ length: Number(modo) || 20 }, (_, i) => { const n = Number(modo) || 20; return { et: `M${i + 1}`, a: i * lung / n, b: (i + 1) * lung / n }; });
// tempo in un tratto: dal traguardo (0) all'arrivo (tempo ufficiale) agli estremi del giro
const tempoTratto = (g, a, b, lung, tGiro = anyOf(null)) => {
  if (!g || g.m[0] > a + 10 || g.m[g.m.length - 1] < b - 10) return null;
  const t0 = a < 1 ? 0 : tempoA(g, Math.max(a, g.m[0]));
  const t1 = b >= lung - 1 && tGiro != null ? tGiro : tempoA(g, Math.min(b, g.m[g.m.length - 1]));
  return t1 - t0;
};
function Microsettori({ sel, rif, tSel, tRif, sessioneId, giriMigliore, lung, settori, etSel, etRif, zoom, onScegli }) {
  const ir = Array.isArray(settori) && settori.length >= 2 ? settori : null;
  const [scelta, setScelta] = useState(() => localStorage.getItem("corda-tele-settori") || "ir");
  const n = scelta === "ir" && ir ? ir.length : MICRO_N.includes(Number(scelta)) ? Number(scelta) : 20;
  const modoIr = scelta === "ir" && !!ir;
  const [tutti, setTutti] = useState(anyOf({}));
  const chiavi = giriMigliore.map((g) => g.numero).join(",");
  useEffect(() => {
    let vivo = true;
    Promise.all(giriMigliore.map((g) => caricaGiro(sessioneId, g.numero).then((x) => [g.numero, x]).catch(() => null)))
      .then((r) => { if (vivo) setTutti(Object.fromEntries(r.filter(Boolean))); });
    return () => { vivo = false; };
  }, [sessioneId, chiavi]);
  if (!sel || !(lung > 0)) return null;
  const scegliN = (x) => { setScelta(x); try { localStorage.setItem("corda-tele-settori", x); } catch { /* niente */ } };
  // tempo tra due metri; null se il giro non copre il tratto (10 m di tolleranza agli estremi)
  // il primo tratto parte dal traguardo (tempo 0), l'ultimo arriva al tempo ufficiale del giro:
  // così la somma dei microsettori è esattamente il tempo del giro
  const passo = lung / n;
  const tempoTra = (g, a, b, tGiro = anyOf(null)) => {
    if (!g || g.m[0] > a + 10 || g.m[g.m.length - 1] < b - 10) return null;
    const t0 = a < 1 ? 0 : tempoA(g, Math.max(a, g.m[0]));
    const t1 = b >= lung - 1 && tGiro != null ? tGiro : tempoA(g, Math.min(b, g.m[g.m.length - 1]));
    return t1 - t0;
  };
  const righe = Array.from({ length: n }, (_, i) => {
    const a = modoIr ? ir[i] * lung : i * passo, b = modoIr ? (i + 1 < n ? ir[i + 1] * lung : lung) : (i + 1) * passo;
    const ts = tempoTra(sel, a, b, tSel), tr = rif ? tempoTra(rif, a, b, tRif) : null;
    let mig = anyOf(null), migN = anyOf(null);
    for (const g of giriMigliore) { const x = tempoTra(tutti[g.numero], a, b, g.tempo); if (x != null && (mig == null || x < mig)) { mig = x; migN = g.numero; } }
    if (ts != null && (mig == null || ts < mig)) { mig = ts; migN = null; }
    return { i, et: modoIr ? `S${i + 1}` : `M${i + 1}`, a, b, ts, tr, d: ts != null && tr != null ? ts - tr : null, mig, migN };
  });
  const somma = (k) => righe.every((r) => r[k] != null) ? righe.reduce((s, r) => s + r[k], 0) : null;
  const totSel = somma("ts"), totRif = rif ? somma("tr") : null, ideale = somma("mig");
  const maxD = Math.max(.02, ...righe.map((r) => Math.abs(r.d ?? 0)));
  const sec = (x) => x == null ? "—" : x.toLocaleString(locale(), { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  const colore = (r) => {
    if (r.ts == null) return "rgba(233,235,238,.08)";
    if (rif && r.d != null) { const q = .25 + .75 * Math.min(1, Math.abs(r.d) / maxD); return Math.abs(r.d) < .0005 ? "rgba(233,235,238,.25)" : r.d > 0 ? `rgba(242,119,112,${q})` : `rgba(76,201,138,${q})`; }
    return r.mig != null && r.ts - r.mig < .0005 ? "var(--viola)" : "rgba(233,235,238,.25)";
  };
  const sopra = (r) => zoom && Math.abs(zoom[0] - r.a) < 1 && Math.abs(zoom[1] - r.b) < 1;
  return (
    <>
      <div className="stit"><span>{modoIr ? t("Settori") : t("Microsettori")}</span><span>{ideale != null ? t("Giro ideale {0}", fmtGiro(ideale)) : ""}</span></div>
      <div className="blocco teleMicro">
        <div className="teleMicroTesta">
          <label className="teleTendina" style={{ flex: "0 1 280px" }}>
            <span>{t("Dividi il giro in")}</span>
            <select value={modoIr ? "ir" : String(n)} onChange={(e) => scegliN(e.target.value)}>
              {ir && <option value="ir">{t("Settori di iRacing ({0})", ir.length)}</option>}
              {MICRO_N.map((x) => <option key={x} value={String(x)}>{t("{0} microsettori ({1})", x, metri(lung / x))}</option>)}
            </select>
          </label>
          <p className="nota" style={{ margin: 0, flex: "1 1 260px" }}>
            {rif ? t("Verde: in quel tratto sei più veloce del giro a confronto; rosso: più lento.") : t("Viola: in quel tratto è il tuo tempo migliore della sessione.")}
            {" "}{modoIr ? t("Tocca un settore per ingrandirlo nelle tracce.") : t("Tocca un microsettore per ingrandirlo nelle tracce.")}
          </p>
        </div>
        <svg className="teleMicroBarra" viewBox={`0 0 ${lung} 1`} preserveAspectRatio="none" role="img" aria-label={modoIr ? t("Settori") : t("Microsettori")}>
          {righe.map((r) => (
            <rect key={r.i} x={r.a + lung * .002} y={0} width={Math.max(1, r.b - r.a - lung * .004)} height={1} fill={colore(r)} style={{ cursor: "pointer" }}
              className={sopra(r) ? "teleMicroSu" : ""} onClick={() => onScegli([r.a, r.b])}><title>{r.et}</title></rect>
          ))}
        </svg>
        {modoIr && (
          <div className="teleMicroEt">
            {righe.map((r) => <span key={r.i} style={{ left: `${((r.a + r.b) / 2 / lung) * 100}%` }}>{r.et}</span>)}
          </div>
        )}
        <div className="teleMicroTab">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th><i className="teleTrSel" />{etSel}</th>
                {rif && <th><i className="teleTrRif" />{etRif}</th>}
                {rif && <th><span className="teleLungo">{t("Differenza")}</span><span className="teleCorto">{t("Diff.")}</span></th>}
                <th><span className="teleLungo">{t("Migliore")}</span><span className="teleCorto">{t("Migl.")}</span></th>
              </tr>
            </thead>
            <tbody>
              {righe.map((r) => {
                const best = r.ts != null && r.mig != null && r.ts - r.mig < .0005;
                return (
                  <tr key={r.i} data-su={sopra(r) ? "1" : "0"} onClick={() => onScegli([r.a, r.b])}>
                    <th>{r.et}<small>{Math.round(r.a)}–{Math.round(r.b)} m</small></th>
                    <td className="mn" data-best={best ? "1" : "0"}>{sec(r.ts)}</td>
                    {rif && <td className="mn">{sec(r.tr)}</td>}
                    {rif && <td className="mn" data-delta={r.d == null ? "pari" : r.d > .0005 ? "perde" : r.d < -.0005 ? "guadagna" : "pari"}>{r.d == null ? "—" : segno(r.d, 3)}</td>}
                    <td className="mn">{sec(r.mig)}<small>{r.mig == null ? "" : r.migN == null ? t("questo giro") : t("Giro {0}", r.migN)}</small></td>
                  </tr>
                );
              })}
              <tr className="teleTot">
                <th>{t("Totale")}</th>
                <td className="mn">{totSel != null ? fmtGiro(totSel) : "—"}</td>
                {rif && <td className="mn">{totRif != null ? fmtGiro(totRif) : "—"}</td>}
                {rif && <td className="mn" data-delta={totSel == null || totRif == null ? "pari" : totSel - totRif > .0005 ? "perde" : totSel - totRif < -.0005 ? "guadagna" : "pari"}>{totSel != null && totRif != null ? segno(totSel - totRif, 3) : "—"}</td>}
                <td className="mn">{ideale != null ? fmtGiro(ideale) : "—"}<small>{t("giro ideale")}</small></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="nota">{t("Migliore: il tempo più basso in quel tratto tra i giri validi di questa sessione. Il giro ideale è la somma dei migliori.")}</p>
      </div>
    </>
  );
}

function AnalisiGiri({ s, giri }) {
  const completi = giri.filter((g) => g.tempo != null && g.pronto);
  const validi = completi.filter((g) => g.tipo === "valido");
  const migliore = [...(validi.length ? validi : completi)].sort((a, b) => a.tempo - b.tempo)[0];
  const [selN, setSelN] = useState(migliore?.numero ?? giri.find((g) => g.pronto)?.numero);
  const [rifK, setRifK] = useState(anyOf(undefined)); // undefined = scelta automatica, "" = nessuno
  const [riferimenti, setRiferimenti] = useState(anyOf([]));
  const [sel, setSel] = useState(anyOf(null));
  const [rif, setRif] = useState(anyOf(null));
  const [errore, setErrore] = useState(anyOf(null));
  const [cursore, setCursore] = useState(anyOf(null));
  const [curvaN, setCurvaN] = useState(0);
  const [zoom, setZoom] = useState(anyOf(null)); // [da, a] in metri, scelto trascinando
  const [seleziona, setSeleziona] = useState(false);
  const [perTratto, setPerTratto] = useState(() => localStorage.getItem("corda-tele-analisi") || "curve");
  const [scheda, setScheda] = useState("principale");
  const [colori, scegli] = useColoriTele();
  const [unita, setUnita] = useUnita();
  const [vediRif, setVediRif] = useState(true);
  const [vediAbs, setVediAbs] = useState(true);
  const [vediTc, setVediTc] = useState(true);
  const [alto, setAlto] = useState(false);
  const [mappaGrande, setMappaGrande] = useState(false);
  const [daM, setDaM] = useState("");
  const [aM, setAM] = useState("");
  const { ref, pieno, apri, chiudi } = usePieno();
  useEffect(() => {
    if (s.pista_id == null || s.auto_id == null) return;
    api("GET", `/api/tele/riferimenti?pista_id=${s.pista_id}&auto_id=${s.auto_id}`).then((r) => setRiferimenti(r.riferimenti || [])).catch(() => {});
  }, [s.id]);
  // possibili confronti: giri dei coach sulla stessa pista e auto, poi gli altri giri della sessione
  const opzioni = [
    ...riferimenti.filter((r) => !(r.sessione_id === s.id && r.numero === selN))
      .map((r) => ({ k: `${r.sessione_id}:${r.numero}`, sessione: r.sessione_id, numero: r.numero, et: r.coach_id === s.utente_id ? t("Il tuo riferimento") : r.nome, tempo: r.tempo, coach: true })),
    ...completi.filter((g) => g.numero !== selN).map((g) => ({ k: `${s.id}:${g.numero}`, sessione: s.id, numero: g.numero, et: t("Giro {0}", g.numero), tempo: g.tempo, migliore: g.numero === migliore?.numero })),
  ];
  const secondo = [...validi].filter((g) => g.numero !== selN).sort((a, b) => a.tempo - b.tempo)[0];
  const auto = opzioni.find((o) => o.coach) || opzioni.find((o) => o.migliore) || opzioni.find((o) => o.numero === secondo?.numero && o.sessione === s.id) || null;
  const scelta = rifK === undefined ? auto : opzioni.find((o) => o.k === rifK) || null;
  useEffect(() => {
    if (selN == null) return;
    setSel(null); setErrore(null);
    caricaGiro(s.id, selN).then(setSel).catch(setErrore);
  }, [selN]);
  useEffect(() => {
    setRif(null); if (!scelta) return;
    let vivo = true; caricaGiro(scelta.sessione, scelta.numero).then((g) => vivo && setRif(g)).catch(setErrore);
    return () => { vivo = false; };
  }, [scelta?.k]);
  const giroSel = giri.find((g) => g.numero === selN);
  if (!completi.length && !giri.some((g) => g.pronto)) return null;
  const rifPronto = scelta ? rif : null;
  const base = rifPronto || sel;
  const lungPista = s.lunghezza_m || (base ? base.m[base.m.length - 1] : 0);
  const curve = base ? nomiCurve(trovaCurve(base).map((c) => zonaCurva(base, c)), base, s.pista_id, lungPista) : [];
  const curva = curve.find((c) => c.numero === curvaN) || null;
  const lung = sel ? sel.m[sel.m.length - 1] : 0;
  const [da, a] = zoom ? [Math.max(sel?.m[0] ?? 0, zoom[0]), Math.min(lung, zoom[1])]
    : curva && base ? [Math.max(sel.m[0], base.m[curva.da] - 40), Math.min(lung, base.m[curva.a] + 40)] : [sel?.m[0] ?? 0, lung];
  const deltaCurva = (c) => {
    if (!rifPronto || !sel) return null;
    const cs = curvaSu(c, base, sel), cr = curvaSu(c, base, rifPronto);
    return (tempoA(sel, sel.m[cs.a]) - tempoA(sel, sel.m[cs.da])) - (tempoA(rifPronto, rifPronto.m[cr.a]) - tempoA(rifPronto, rifPronto.m[cr.da]));
  };
  const etSel = t("Giro {0}", selN), etRif = scelta?.et || "";
  const vaiZoom = (z) => { setZoom(z); setSeleziona(false); setCursore(null); setDaM(z ? String(Math.round(z[0])) : ""); setAM(z ? String(Math.round(z[1])) : ""); };
  const mostraTratto = (e) => {
    e.preventDefault();
    const x = parseFloat(daM.replace(",", ".")), y = parseFloat(aM.replace(",", "."));
    if (!isFinite(x) || !isFinite(y)) return;
    const m0 = Math.max(sel?.m[0] ?? 0, Math.min(x, y)), m1 = Math.min(lung, Math.max(x, y));
    if (m1 - m0 >= 20) { vaiZoom([m0, m1]); setCurvaN(0); }
  };
  const tratto = zoom || curva ? [da, a] : null;
  const rifV = vediRif ? rifPronto : null;
  const vento = (giroSel?.condizioni?.ventoKmh != null ? giroSel.condizioni : (giri.find((g) => g.tipo === "valido") || giri[0])?.condizioni) || null;
  const conTc = Array.isArray(sel?.tc);
  const settori = s.settori || SETTORI_PISTE[s.pista_id] || null;
  const modo = perTratto === "ir" && !settori ? "curve" : perTratto;
  const tratti = modo === "curve" || !sel ? null : trattiGiro(modo, settori, lungPista);
  const cambiaModo = (x) => { setPerTratto(x); setZoom(null); setCurvaN(0); setCursore(null); try { localStorage.setItem("corda-tele-analisi", x); } catch { /* niente */ } };
  const deltaTratto = (tt) => {
    if (!rifPronto || !sel) return null;
    const x = tempoTratto(sel, tt.a, tt.b, lungPista, giroSel?.tempo ?? null), y = tempoTratto(rifPronto, tt.a, tt.b, lungPista, scelta?.tempo ?? null);
    return x == null || y == null ? null : x - y;
  };
  const suTratto = (tt) => zoom && Math.abs(zoom[0] - tt.a) < 1 && Math.abs(zoom[1] - tt.b) < 1;
  return (
    <>
      <div className="stit"><span>{t("Analisi del giro")}</span><span>{giroSel?.tempo != null ? fmtGiro(giroSel.tempo) : ""}</span></div>
      <div ref={ref} className={"blocco teleAnalisi" + (pieno ? " telePieno" : "")} style={stileColori(colori)}>
        <div className="teleTendine">
          <label className="teleTendina">
            <span><i className="teleTrSel" />{t("Giro")}</span>
            <select value={selN ?? ""} onChange={(e) => { setSelN(Number(e.target.value)); setCursore(null); setZoom(null); }}>
              {giri.filter((g) => g.pronto).map((g) => (
                <option key={g.numero} value={g.numero}>
                  {t("Giro {0}", g.numero)}{g.tempo != null ? ` · ${fmtGiro(g.tempo)}` : ""}{g.numero === migliore?.numero ? ` ★ ${t("migliore")}` : g.tipo === "nonvalido" ? ` · ${tr(TIPI_GIRO.nonvalido)}` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="teleTendina">
            <span><i className="teleTrRif" />{t("Confronta con")}</span>
            <select value={scelta?.k ?? ""} onChange={(e) => setRifK(e.target.value)}>
              <option value="">{t("Nessuno")}</option>
              {opzioni.map((o) => (
                <option key={o.k} value={o.k}>
                  {o.coach ? o.et : t("Giro {0}", o.numero)} · {fmtGiro(o.tempo)}{o.migliore ? ` ★ ${t("migliore")}` : ""}
                </option>
              ))}
            </select>
          </label>
          {sel && (
            <div className="teleRiass">
              {scelta && giroSel?.tempo != null && (
                <span data-delta={giroSel.tempo - scelta.tempo > .0005 ? "perde" : giroSel.tempo - scelta.tempo < -.0005 ? "guadagna" : "pari"}>
                  {t("Differenza")} <b className="mn">{segno(giroSel.tempo - scelta.tempo)} s</b>
                </span>
              )}
            </div>
          )}
        </div>
        <div className="teleSchede" role="tablist" aria-label={t("Sezioni della telemetria")}>
          {[["principale", "Principale"], ["guida", "Stile di guida"], ["assetto", "Assetto"]].map(([k, n]) => (
            <button key={k} role="tab" aria-selected={scheda === k} data-on={scheda === k ? "1" : "0"} onClick={() => setScheda(k)}>{t(n)}</button>
          ))}
        </div>
        {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
        {!sel && !errore && <Caricamento />}
        {sel && (
          <>
            <BarraTracce zoom={zoom} setZoom={vaiZoom} seleziona={seleziona} setSeleziona={setSeleziona} colori={colori} scegli={scegli}
              etSel={etSel} etRif={etRif} pieno={pieno} apri={apri} chiudi={chiudi}>
            <label className="teleTendina teleAnalizza">
              <span>{t("Analizza per")}</span>
              <select value={modo} onChange={(e) => cambiaModo(e.target.value)}>
                <option value="curve">{t("Curve")}</option>
                {settori && <option value="ir">{t("Settori di iRacing ({0})", settori.length)}</option>}
                {MICRO_N.map((x) => <option key={x} value={String(x)}>{t("{0} microsettori ({1})", x, metri(lungPista / x))}</option>)}
              </select>
            </label>
            {tratti ? (
                <div className="filtriNote teleCurve">
                  <button data-on={!zoom ? "1" : "0"} onClick={() => vaiZoom(null)}>{t("Tutto il giro")}</button>
                  {tratti.map((tt) => {
                    const d = deltaTratto(tt);
                    return (
                      <button key={tt.et} title={`${metri(tt.a)} – ${metri(tt.b)}`} data-on={suTratto(tt) ? "1" : "0"} onClick={() => vaiZoom([tt.a, tt.b])}>
                        {tt.et}{d != null && <small data-delta={d > .0005 ? "perde" : d < -.0005 ? "guadagna" : "pari"}>{segno(d, 3)}</small>}
                      </button>
                    );
                  })}
                </div>
            ) : curve.length > 0 ? (
                <div className="filtriNote teleCurve">
                  <button data-on={!curva && !zoom ? "1" : "0"} onClick={() => { setCurvaN(0); vaiZoom(null); }}>{t("Tutto il giro")}</button>
                  {curve.map((c) => {
                    const d = deltaCurva(c);
                    return (
                      <button key={c.numero} title={c.nome || undefined} data-on={curvaN === c.numero && !zoom ? "1" : "0"} onClick={() => { setCurvaN(c.numero); vaiZoom(null); }}>
                        {etCurva(c)}{d != null && <small data-delta={d > .0005 ? "perde" : d < -.0005 ? "guadagna" : "pari"}>{segno(d, 3)}</small>}
                      </button>
                    );
                  })}
                </div>
            ) : <span className="teleBarraSpazio" />}
            </BarraTracce>
            {scelta && !rifPronto ? <Caricamento /> : scheda === "guida" ? (
              <>
                <CerchioAderenza sel={sel} rif={rifPronto} da={da} a={a} etSel={etSel} etRif={etRif} />
                <FormaFrenata sel={sel} rif={rifPronto} base={base} curve={curva ? [curva] : curve} />
                <SforzoGomme sel={sel} rif={rifPronto} base={base} curve={curve} etSel={etSel} etRif={etRif} />
                <Costanza s={s} giri={giri} base={base} curve={curve} selN={selN} />
              </>
            ) : scheda === "assetto" ? (
              <>
                {haDati(sel, "s0") || haDati(sel, "h0") ? (
                  <>
                    <Tracce sel={sel} rif={rifPronto} da={da} a={a} cursore={cursore} setCursore={setCursore} curve={curve} base={base} unita={unita}
                      onZoom={vaiZoom} seleziona={seleziona} riempi={pieno} canali={[...TRACCE.filter((tc) => tc.k === "delta" || tc.k === "v"), ...SOSP, ...ALTEZZA]} />
                    <RiassuntoSosp sel={sel} rif={rifPronto} da={da} a={a} etSel={etSel} etRif={etRif} />
                  </>
                ) : <p className="nota">{t("Questo giro non ha i dati delle sospensioni.")}</p>}
                {!haDati(sel, "h0") && haDati(sel, "s0") && <p className="nota">{t("L'altezza da terra arriva dai giri registrati con l'app 0.4.0 o successiva.")}</p>}
                <GommeGiro sel={sel} rif={rifPronto} etSel={etSel} etRif={etRif} />
              </>
            ) : (
              <>
                <div className="teleOpz">
                  {rifPronto && <button type="button" className="teleTog" aria-pressed={vediRif} onClick={() => setVediRif(!vediRif)}><i className="teleTrRif" />{etRif}</button>}
                  <button type="button" className="teleTog" aria-pressed={vediAbs} onClick={() => setVediAbs(!vediAbs)}><i className="teleSegAbs" />ABS</button>
                  {conTc && <button type="button" className="teleTog" aria-pressed={vediTc} onClick={() => setVediTc(!vediTc)}><i className="teleSegTc" />{t("TC (stima)")}</button>}
                  <span className="teleUnita" role="group" aria-label={t("Unità della velocità")}>
                    <button type="button" aria-pressed={unita === "kmh"} onClick={() => setUnita("kmh")}>km/h</button>
                    <button type="button" aria-pressed={unita === "mph"} onClick={() => setUnita("mph")}>mph</button>
                  </span>
                  <button type="button" className="teleTog" aria-pressed={alto} onClick={() => setAlto(!alto)}>{t("Grafici più alti")}</button>
                  <form className="teleDaA" onSubmit={mostraTratto}>
                    <label>{t("Da")} <input inputMode="numeric" value={daM} onChange={(e) => setDaM(e.target.value)} placeholder="800" aria-label={t("Da metri")} /></label>
                    <label>{t("a")} <input inputMode="numeric" value={aM} onChange={(e) => setAM(e.target.value)} placeholder="900" aria-label={t("A metri")} /> m</label>
                    <button type="submit" className="teleBtn">{t("Mostra")}</button>
                  </form>
                </div>
                {tratto && <p className="nota teleTrattoNota">{t("Tratto {0} – {1} · evidenziato anche sulla mappa", metri(da).replace(/ m$/, ""), metri(a))}</p>}
                <div className="teleVista">
                  <div className="teleVLett">
                    <LetturaGiro sel={sel} rif={rifV} base={base} curve={curve} m={cursore ?? da} unita={unita} etSel={etSel} etRif={etRif} />
                  </div>
                  <div className="teleVMappa">
                    <MappaGiro sel={sel} rif={rifV} curve={curve} base={base} cursore={cursore ?? da} curva={curva} tratto={tratto}
                      vediAbs={vediAbs} vediTc={vediTc && conTc} vento={vento} unita={unita} onIngrandisci={() => setMappaGrande(true)} />
                  </div>
                  <div className="teleVGrafici">
                    <Tracce sel={sel} rif={rifV} da={da} a={a} cursore={cursore} setCursore={setCursore} curve={curve} base={base}
                      onZoom={vaiZoom} seleziona={seleziona} riempi={pieno} unita={unita} vediAbs={vediAbs} vediTc={vediTc && conTc} alto={alto} />
                    <p className="nota">
                      {notaTracce()}
                      {rifV ? " " + t("Delta: sopra lo zero perdi tempo, sotto lo guadagni.") : ""}
                      {" " + t("Arancio: interviene l'ABS. Azzurro: interviene il TC (stimato dallo slittamento delle ruote).")}
                      {!conTc ? " " + t("Il TC si vede nei giri registrati con l'app 0.5.0 o successiva.") : ""}
                    </p>
                  </div>
                </div>
                {mappaGrande && <MappaGrande sel={sel} rif={rifV} curve={curve} base={base} cursore={cursore ?? da} setCursore={setCursore} curva={curva} tratto={tratto}
                  vediAbs={vediAbs} vediTc={vediTc && conTc} vento={vento} unita={unita} etSel={etSel} etRif={etRif} chiudi={() => setMappaGrande(false)} />}
                {curva && <PuntiCurva c={curva} sel={sel} rif={rifPronto} base={base} etSel={etSel} etRif={etRif} unita={unita} />}
                {!curva && curve.length > 0 && <p className="nota">{t("Scegli una curva per vedere frenata, velocità minima e riapertura del gas.")}</p>}
              </>
            )}
          </>
        )}
      </div>
      {sel && scheda === "principale" && (!scelta || rifPronto) && (
        <Microsettori sel={sel} rif={rifPronto} settori={s.settori || SETTORI_PISTE[s.pista_id] || null} tSel={giroSel?.tempo ?? null} tRif={scelta?.tempo ?? null} sessioneId={s.id} giriMigliore={validi.length ? validi : completi} lung={lungPista}
          etSel={etSel} etRif={etRif} zoom={zoom} onScegli={(z) => {
            vaiZoom(z);
            const el = ref.current?.querySelector(".teleBarra");
            if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
          }} />
      )}
    </>
  );
}

/* ── Coach AI ────────────────────────────────────────────────────────
   Misure e controlli sul server (server/src/coach): il sito mostra e basta.
   Il debrief automatico c'è sempre; il testo scritto dall'AI e le domande
   solo con il Coach AI attivo e la chiave Anthropic su Render. */
const descriviMisura = (c) => {
  if (!c.tipo || c.tipo === "libero") return "";
  const soglia = Number(c.soglia).toLocaleString(locale(), { maximumFractionDigits: 2 });
  const curva = c.curva ? `C${c.curva}` : "";
  return c.tipo === "frenata" ? t("Frenata in {0} entro {1} m dal coach", curva, soglia)
    : c.tipo === "minima" ? t("Velocità minima in {0}: al massimo {1} km/h sotto il coach", curva, soglia)
    : c.tipo === "gas" ? t("Gas pieno in {0} al massimo {1} m dopo il coach", curva, soglia)
    : t("Giri entro {0} s dal migliore", soglia);
};

/* Scelta della misura di un compito (area coach). Le curve sono quelle del
   giro migliore del coach sulla pista e auto scelte. */
function MisuraCompito({ valore, cambia }) {
  const [comb, setComb] = useState(anyOf(null));
  const [curve, setCurve] = useState(anyOf([]));
  const [errore, setErrore] = useState(anyOf(null));
  useEffect(() => { api("GET", "/api/coach-ai/combinazioni").then((r) => setComb(r.combinazioni)).catch(() => setComb([])); }, []);
  const tipo = valore?.tipo || "";
  const chiaveComb = valore?.pista_id != null ? `${valore.pista_id}:${valore.auto_id}` : "";
  useEffect(() => {
    if (!chiaveComb) { setCurve([]); return; }
    setErrore(null);
    api("GET", `/api/coach-ai/curve?pista_id=${valore.pista_id}&auto_id=${valore.auto_id}`).then((r) => setCurve(r.curve)).catch((e) => { setCurve([]); setErrore(e); });
  }, [chiaveComb]);
  const imposta = (x) => cambia(x && x.tipo ? { ...(valore || {}), ...x } : null);
  const conCurva = tipo && tipo !== "costanza";
  const sogliaBase = { frenata: 5, minima: 2, gas: 10, costanza: 0.3 };
  return (
    <div className="misuraCompito">
      <div className="campo">
        <label htmlFor="misuraTipo">{t("Misuralo con la telemetria (facoltativo)")}</label>
        <select id="misuraTipo" value={tipo} onChange={(e) => {
          const v = e.target.value;
          imposta(v ? { tipo: v, soglia: sogliaBase[v] } : null);
        }}>
          <option value="">{t("No, solo testo")}</option>
          <option value="frenata">{t("Punto di frenata in una curva")}</option>
          <option value="minima">{t("Velocità minima in una curva")}</option>
          <option value="gas">{t("Gas pieno in uscita da una curva")}</option>
          <option value="costanza">{t("Costanza sul giro")}</option>
        </select>
      </div>
      {conCurva && (comb && comb.length === 0
        ? <p className="nota">{t("Per misurare una curva serve un tuo giro valido su quella pista con quella auto: guida con l'app CORDA Telemetria collegata, poi torna qui.")}</p>
        : (
          <div className="misuraRiga">
            <div className="campo">
              <label htmlFor="misuraComb">{t("Pista e auto")}</label>
              <select id="misuraComb" value={chiaveComb} onChange={(e) => {
                const x = (comb || []).find((c) => `${c.pista_id}:${c.auto_id}` === e.target.value);
                imposta(x ? { tipo, pista_id: x.pista_id, auto_id: x.auto_id, pista: x.pista, auto: x.auto, curva: null } : { tipo, pista_id: null, auto_id: null, curva: null });
              }}>
                <option value="">{comb ? t("Scegli…") : t("Caricamento…")}</option>
                {(comb || []).map((c) => <option key={`${c.pista_id}:${c.auto_id}`} value={`${c.pista_id}:${c.auto_id}`}>{c.pista} · {c.auto}</option>)}
              </select>
            </div>
            <div className="campo">
              <label htmlFor="misuraCurva">{t("Curva")}</label>
              <select id="misuraCurva" value={valore?.curva || ""} disabled={!curve.length} onChange={(e) => imposta({ tipo, curva: e.target.value || null })}>
                <option value="">{t("Scegli…")}</option>
                {curve.map((c) => <option key={c.et} value={c.et}>C{c.et}{c.nome ? ` · ${c.nome}` : ""}</option>)}
              </select>
            </div>
          </div>
        ))}
      {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
      {tipo && (
        <div className="campo">
          <label htmlFor="misuraSoglia">{tipo === "frenata" ? t("Tolleranza rispetto al tuo punto di frenata (m)")
            : tipo === "minima" ? t("Quanti km/h sotto la tua velocità minima va bene")
            : tipo === "gas" ? t("Quanti metri dopo di te va bene il gas pieno")
            : t("Entro quanti secondi dal suo giro migliore")}</label>
          <input id="misuraSoglia" type="number" inputMode="decimal" min="0" step={tipo === "costanza" ? "0.05" : "1"} value={valore?.soglia ?? ""}
                 onChange={(e) => imposta({ tipo, soglia: e.target.value === "" ? "" : Number(e.target.value) })} />
        </div>
      )}
      {tipo && <p className="nota" style={{ marginTop: 4 }}>{t("Il Coach AI conterà in quanti giri il pilota ci riesce e te lo mostrerà nel debrief di ogni sessione.")}</p>}
    </div>
  );
}
const misuraCompleta = (m) => !m || (m.soglia !== "" && m.soglia != null && (m.tipo === "costanza" || (m.pista_id != null && m.curva)));

function CoachAI({ id }) {
  const [d, setD] = useState(anyOf(null));
  const [errore, setErrore] = useState(anyOf(null));
  const [domanda, setDomanda] = useState("");
  const [invio, setInvio] = useState(false);
  const lingua = linguaCorrente();
  useEffect(() => { setD(null); api("GET", `/api/coach-ai/sessioni/${id}?lingua=${lingua}`).then(setD).catch(setErrore); }, [id, lingua]);
  const chiedi = async (testo = "") => {
    const q = (testo || domanda).trim();
    if (q.length < 2) return;
    setInvio(true); setErrore(null);
    try {
      const r = await api("POST", `/api/coach-ai/sessioni/${id}/domande`, { corpo: { testo: q, lingua } });
      setD((x) => ({ ...x, messaggi: [...x.messaggi, { id: `q${Date.now()}`, ruolo: "pilota", testo: q }, r.messaggio], chat: r.chat }));
      setDomanda("");
    } catch (e) { setErrore(e); } finally { setInvio(false); }
  };
  if (!d && !errore) return (
    <><div className="stit"><span>✦ {t("Coach AI")}</span></div><div className="blocco"><p className="nota" style={{ margin: 0 }}>{t("Il Coach AI sta analizzando i tuoi giri…")}</p></div></>
  );
  const db = d?.debrief, m = db?.misure, tx = db?.testo, chat = d?.chat;
  const sec = (x, n = 3) => (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toLocaleString(locale(), { minimumFractionDigits: n, maximumFractionDigits: n });
  const ESITI = { fatto: t("ci sei"), in_corso: t("stai migliorando"), da_lavorare: t("da lavorare") };
  return (
    <>
      <div className="stit"><span>✦ {t("Coach AI")}</span><span>{db ? (db.fonte === "ai" ? t("scritto dall'AI") : t("debrief automatico")) : ""}</span></div>
      <div className="blocco coachAi">
        {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
        {d && !db && <p className="nota" style={{ margin: 0 }}>{t("Nessun giro valido da analizzare in questa sessione.")}</p>}
        {db && (
          <>
            <div className="aiNumeri">
              <div><small>{m.confronto === "coach" ? t("Contro {0}", m.coach) : t("Contro il tuo giro ideale")}</small><b className="mn">{sec(m.distacco)} s</b></div>
              {m.correzione != null && <div><small>{t("Condizioni pista")}</small><b className="mn">{sec(m.correzione, 2)} s</b></div>}
              {m.distacco_corretto != null && <div><small>{t("Distacco corretto")}</small><b className="mn">{sec(m.distacco_corretto)} s</b></div>}
              <div><small>{t("Costanza")}</small><b className="mn">{t("{0} su {1}", m.costanza.entro_3_decimi, m.giri_validi)}</b><small>{t("giri entro 3 decimi")}</small></div>
            </div>
            <p className="aiSintesi">{tx.sintesi}</p>
            {tx.punti.map((p, i) => {
              const c = m.curve.find((x) => x.et === p.curva);
              return (
                <div className="aiPunto" key={i}>
                  <div className="aiPuntoTesta"><b>{p.titolo}</b>{c ? <span className={"mn " + (c.perdita > 0 ? "teleNo" : "teleBest")}>{sec(c.perdita, 2)} s</span> : null}</div>
                  <p>{p.spiegazione}</p>
                </div>
              );
            })}
            {m.compiti.length > 0 && (
              <>
                <p className="aiEtichetta">{t("Compiti del coach")}</p>
                {m.compiti.map((c) => (
                  <div className="aiCompito" key={c.id}>
                    <div className="aiPuntoTesta"><b>{c.testo}</b>{c.misurabile && <span className="aiEsito" data-esito={c.esito}>{ESITI[c.esito]}</span>}</div>
                    {c.misurabile ? (
                      <>
                        <span className="nn">{descriviMisura(c)} · {t("riuscito in {0} giri su {1}", c.riusciti, c.totale)}</span>
                        <span className="teleIxBarra"><i style={{ width: `${Math.max(2, Math.round(100 * c.riusciti / Math.max(1, c.totale)))}%` }} data-v={c.esito === "fatto" ? "2" : c.esito === "da_lavorare" ? "1" : "0"} /></span>
                      </>
                    ) : <span className="nn">{c.motivo === "senza_riferimento" ? t("Si misura quando il tuo coach ha un giro su questa pista con questa auto.") : c.motivo === "curva_non_trovata" ? t("La curva di questo compito non si trova in questa sessione.") : t("Compito da svolgere, non misurato dalla telemetria.")}</span>}
                  </div>
                ))}
              </>
            )}
            <div className="aiEsercizio">
              <small>{t("Esercizio per la prossima uscita")}</small>
              <b>{tx.esercizio.titolo}</b>
              <p>{tx.esercizio.istruzioni}</p>
            </div>
          </>
        )}
        {db && chat?.attiva && (
          <div className="aiChat">
            <p className="aiEtichetta">{t("Chiedi al Coach AI")}</p>
            {d.messaggi.map((x) => <div key={x.id} className="aiMsg" data-ruolo={x.ruolo}>{x.testo}</div>)}
            {chat.disponibile ? (
              <>
                {d.messaggi.length === 0 && (
                  <div className="aiSuggerimenti">
                    {[t("Dove perdo più tempo?"), t("Come miglioro la frenata nella curva peggiore?"), t("Come è andata la costanza?")].map((q) => (
                      <button key={q} className="b b-ghost" disabled={invio} onClick={() => chiedi(q)}>{q}</button>
                    ))}
                  </div>
                )}
                <div className="aiScrivi">
                  <label htmlFor="aiDomanda" className="sr">{t("La tua domanda")}</label>
                  <textarea id="aiDomanda" rows={2} maxLength={1000} value={domanda} placeholder={t("Scrivi una domanda sulla sessione…")} onChange={(e) => setDomanda(e.target.value)} />
                  <button className="b b-rosso" disabled={invio || domanda.trim().length < 2} onClick={() => chiedi()}>{invio ? t("Invio…") : t("Chiedi")}</button>
                </div>
                <p className="nota" style={{ marginBottom: 0 }}>{t("Risponde solo con i dati di questa sessione e non tocca l'assetto: per quello chiedi al tuo coach.")} {t("Domande oggi: {0} su {1}.", chat.domande_oggi, chat.limite_giorno)}</p>
              </>
            ) : <p className="nota" style={{ margin: 0 }}>{t("Le domande al Coach AI arrivano presto. Intanto il debrief qui sopra si aggiorna da solo a ogni sessione.")}</p>}
          </div>
        )}
        {db && <p className="nota" style={{ marginBottom: 0 }}>{t("Il Coach AI non sostituisce il tuo coach: analizza i dati e ti aiuta ad allenarti. Le decisioni su guida, assetto e obiettivi restano del coach.")}</p>}
      </div>
    </>
  );
}

function DettaglioSessione({ id, indietro, indice = null }) {
  const [d, setD] = useState(anyOf(null));
  const [errore, setErrore] = useState(anyOf(null));
  useEffect(() => { api("GET", `/api/tele/sessioni/${id}`).then(setD).catch(setErrore); }, [id]);
  if (!d && !errore) return <Caricamento />;
  const s = d?.sessione, giri = d?.giri || [];
  const migliore = s?.migliore;
  const numMigliore = giri.find((g) => g.tipo === "valido" && g.tempo === migliore)?.numero;
  const c = (giri.find((g) => g.tipo === "valido") || giri[0])?.condizioni;
  const elimina = async () => {
    if (!window.confirm(t("Eliminare questa sessione? I giri non si potranno recuperare."))) return;
    try { await api("DELETE", `/api/tele/sessioni/${id}`); indietro(true); } catch (e) { setErrore(e); }
  };
  return (
    <>
      <button className="b b-ghost" style={{ padding: "6px 12px", fontSize: 13, marginBottom: 12 }} onClick={() => indietro(false)}>← {t("Tutte le sessioni")}</button>
      {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
      {s && (
        <>
          <div className="stit"><span>{s.pista}</span><span>{s.auto}</span></div>
          <div className="blocco">
            <p className="nota" style={{ marginTop: 0 }}>
              {[!s.mia && s.nome, dataOra(s.iniziata_il || s.creata_il), tr(tipoSessione(s.tipo)), s.gommatura && t("gommatura {0}", tr(s.gommatura).toLowerCase())].filter(Boolean).join(" · ")}
            </p>
            {c && (
              <div className="teleCond">
                <div><small>{t("Aria")}</small><b className="mn">{num1(c.aria)} °C</b></div>
                <div><small>{t("Pista")}</small><b className="mn">{num1(c.pista)} °C</b></div>
                <div><small>{t("Umidità")}</small><b className="mn">{c.umidita}%</b></div>
                <div><small>{t("Vento")}</small><b className="mn">{Math.round(c.ventoKmh)} km/h</b><small>{t("da {0}", daDove(c.ventoDa))}</small></div>
                <div><small>{t("Meteo")}</small><b>{tr(c.cielo)}</b><small>{tr(c.asfalto)}</small></div>
              </div>
            )}
            {indice && <div style={{ marginTop: 14 }}><IndicePista ix={indice} esteso /></div>}
            <PerchePista ix={indice} c={c} />
          </div>
          <CoachAI id={s.id} />
          <AnalisiGiri key={s.id} s={s} giri={giri} />
          <div className="stit"><span>{t("Giri")}</span><span>{tr(giri.length)}</span></div>
          <div className="blocco">
            {giri.map((g) => (
              <div className="riga teleGiro" key={g.id}>
                <span><b>{t("Giro {0}", g.numero)}</b> <span className={g.numero === numMigliore ? "teleBest" : g.tipo === "nonvalido" ? "teleNo" : "nn"}>
                  {g.numero === numMigliore ? t("migliore") : tr(TIPI_GIRO[g.tipo] || g.tipo)}</span></span>
                <span className="mn">{fmtGiro(g.tempo)}</span>
                <span className="mn nn">{g.tipo === "valido" && migliore != null && g.tempo !== migliore ? `+${num1(g.tempo - migliore)}` : ""}</span>
                <span className="nn">{t("pista {0}°", Math.round(g.condizioni.pista))}</span>
              </div>
            ))}
          </div>
          {s.mia && <button className="b b-ghost" style={{ marginTop: 14 }} onClick={elimina}>{t("Elimina sessione")}</button>}
        </>
      )}
      <div style={{ height: 40 }} />
    </>
  );
}

/* ── Telemetria in diretta ─────────────────────────────────────────────
   Il sito chiede al server ogni secondo i campioni nuovi del giro in corso
   (solo quelli che mancano) e li ridisegna. Il confronto è con il giro del
   coach sulla stessa pista e auto, se c'è, o con il migliore della diretta. */
// campioni grezzi (un punto ogni ~3 m a 20 Hz) sulla griglia della dashboard: un punto ogni 2 m
function griglia(c, passo = 2) {
  const n = c?.m?.length || 0; if (n < 2) return null;
  const o = { passo, m: anyOf([]), t: anyOf([]), v: anyOf([]), gas: anyOf([]), freno: anyOf([]), marcia: anyOf([]), sterzo: anyOf([]), lat: anyOf([]), lon: anyOf([]) };
  const fine = c.m[n - 1];
  let j = 0;
  for (let m = Math.max(0, Math.ceil(c.m[0] / passo) * passo); m <= fine; m += passo) {
    while (j < n - 2 && c.m[j + 1] < m) j++;
    const m0 = c.m[j], m1 = c.m[j + 1], q = m1 > m0 ? Math.max(0, Math.min(1, (m - m0) / (m1 - m0))) : 0;
    const li = (k) => c[k][j] + (c[k][j + 1] - c[k][j]) * q;
    o.m.push(m); o.t.push(li("t")); o.v.push(li("v")); o.gas.push(li("gas")); o.freno.push(li("freno"));
    o.marcia.push(c.marcia[q < .5 ? j : j + 1]); o.sterzo.push(li("sterzo")); o.lat.push(li("lat")); o.lon.push(li("lon"));
  }
  return o.m.length >= 2 ? o : null;
}

function TelemetriaLive({ utente, nome, indietro }) {
  const [v, setV] = useState(anyOf(null));
  const [errore, setErrore] = useState(anyOf(null));
  const [corrente, setCorrente] = useState(anyOf(null));  // { numero, c: campioni grezzi }
  const [migliore, setMigliore] = useState(anyOf(null));  // { numero, tempo, g }
  const [riferimenti, setRiferimenti] = useState(anyOf([]));
  const [rifK, setRifK] = useState(anyOf(undefined));
  const [rifCoach, setRifCoach] = useState(anyOf(null));
  const stato = useRef({ numero: anyOf(null), c: anyOf(null) });
  const [zoom, setZoom] = useState(anyOf(null));
  const [seleziona, setSeleziona] = useState(false);
  const [colori, scegli] = useColoriTele();
  const { ref, pieno, apri, chiudi } = usePieno();
  useEffect(() => {
    let vivo = true, timer: any = 0;
    const giro = async () => {
      try {
        const s = stato.current;
        const q = s.numero != null ? `?giro=${s.numero}&da=${s.c?.m.length || 0}` : "";
        const r = await api("GET", `/api/tele/live/${utente}${q}`);
        if (!vivo) return;
        setErrore(null);
        const c = r.corrente;
        if (!c) { s.numero = null; s.c = null; }
        else if (c.numero !== s.numero || c.da === 0) { s.numero = c.numero; s.c = c.campioni; }
        else for (const k of Object.keys(c.campioni)) s.c[k] = s.c[k].concat(c.campioni[k]);
        setCorrente(s.c ? { numero: s.numero, c: s.c, n: s.c.m.length } : null);
        setV(r);
      } catch (e) { if (vivo) setErrore(e); }
      if (vivo) timer = setTimeout(giro, document.hidden ? 5000 : 1000);
    };
    giro();
    return () => { vivo = false; clearTimeout(timer); };
  }, [utente]);
  // il migliore della diretta, quando cambia
  const numMigliore = v?.migliore?.numero;
  useEffect(() => {
    if (numMigliore == null) return;
    api("GET", `/api/tele/live/${utente}/migliore`).then((r) => setMigliore({ numero: r.numero, tempo: r.tempo, g: griglia(r.campioni) })).catch(() => {});
  }, [numMigliore]);
  // giri dei coach sulla stessa pista e auto
  const pista = v?.info?.pistaId, auto = v?.info?.autoId;
  useEffect(() => {
    if (pista == null || auto == null) return;
    api("GET", `/api/tele/riferimenti?pista_id=${pista}&auto_id=${auto}`).then((r) => setRiferimenti(r.riferimenti || [])).catch(() => {});
  }, [pista, auto]);
  const opzioni = [
    ...riferimenti.map((r) => ({ k: `${r.sessione_id}:${r.numero}`, sessione: r.sessione_id, numero: r.numero, et: r.coach_id === utente ? t("Il tuo riferimento") : r.nome, tempo: r.tempo, coach: true })),
    ...(migliore ? [{ k: "live", et: t("Migliore di oggi"), tempo: migliore.tempo, numero: migliore.numero, coach: false }] : []),
  ];
  const scelta = rifK === undefined ? opzioni[0] || null : opzioni.find((o) => o.k === rifK) || null;
  useEffect(() => {
    setRifCoach(null);
    if (!scelta?.coach) return;
    let vivo = true; caricaGiro(scelta.sessione, scelta.numero).then((g) => vivo && setRifCoach(g)).catch(() => {});
    return () => { vivo = false; };
  }, [scelta?.k]);
  const rif = !scelta ? null : scelta.coach ? rifCoach : migliore?.g || null;
  const sel = corrente ? griglia(corrente.c) : null;
  const info = v?.info, u = v?.ultimo;
  const lung = info?.lunghezzaM || rif?.m[rif.m.length - 1] || sel?.m[sel.m.length - 1] || 1000;
  const posM = sel ? sel.m[sel.m.length - 1] : null;
  const deltaOra = sel && rif && posM != null && posM <= rif.m[rif.m.length - 1] ? tempoA(sel, posM) - tempoA(rif, posM) : null;
  const curve = rif ? nomiCurve(trovaCurve(rif).map((c) => zonaCurva(rif, c)), rif, pista, lung) : [];
  const vaiZoom = (z) => { setZoom(z); setSeleziona(false); };
  const ultimiGiri = [...(v?.giri || [])].reverse().slice(0, 12);
  const giroIn = sel ? sel.t[sel.t.length - 1] : null;
  return (
    <>
      <button className="b b-ghost" style={{ padding: "6px 12px", fontSize: 13, marginBottom: 12 }} onClick={indietro}>← {t("Tutte le sessioni")}</button>
      <div className="stit"><span><i className={"teleLivePt" + (v?.attiva ? "" : " ferma")} />{v?.attiva ? t("In diretta") : t("Diretta ferma")}{nome ? ` · ${nome}` : ""}</span><span>{info ? info.auto : ""}</span></div>
      {errore && !v && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
      {!v && !errore && <Caricamento />}
      {v && !v.attiva && (
        <p className="nota">{v.aggiornato ? t("Nessun dato dalle {0}. Quando si torna in pista la diretta riparte da sola; i giri completi arrivano a fine sessione nell'elenco delle sessioni.", new Date(v.aggiornato).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })) : t("In questo momento non c'è nessuna diretta.")}</p>
      )}
      {v && v.info && (
        <div ref={ref} className={"blocco teleAnalisi" + (pieno ? " telePieno" : "")} style={stileColori(colori)}>
          <p className="nota" style={{ marginTop: 0 }}>
            {[info.pista, tr(tipoSessione(info.tipo)), info.condizioni && `${t("aria")} ${num1(info.condizioni.aria)} °C`, info.condizioni && `${t("pista")} ${num1(info.condizioni.pista)} °C`].filter(Boolean).join(" · ")}
          </p>
          <div className="teleOra">
            <div><small>{t("Giro")}</small><b className="mn">{corrente ? corrente.numero : "—"}</b><small className="mn">{giroIn != null ? fmtGiro(giroIn) : u?.box ? t("ai box") : ""}</small></div>
            <div><small>{t("Velocità")}</small><b className="mn">{u ? Math.round(u.v) : "—"}</b><small>km/h</small></div>
            <div><small>{t("Marcia")}</small><b className="mn">{u ? (u.marcia === 0 ? "N" : u.marcia < 0 ? "R" : u.marcia) : "—"}</b><small>&nbsp;</small></div>
            <div><small>{t("Delta")}</small><b className="mn" data-delta={deltaOra == null ? "pari" : deltaOra > .005 ? "perde" : deltaOra < -.005 ? "guadagna" : "pari"}>{deltaOra == null ? "—" : segno(deltaOra, 3)}</b><small>{scelta ? scelta.et : t("nessun confronto")}</small></div>
          </div>
          {u && (
            <div className="telePedali">
              <span>{t("Gas")}</span><i><b style={{ width: `${Math.max(0, Math.min(100, u.gas))}%` }} className="g" /></i>
              <span>{t("Freno")}</span><i><b style={{ width: `${Math.max(0, Math.min(100, u.freno))}%` }} className="f" /></i>
            </div>
          )}
          {opzioni.length > 0 && (
            <div className="teleTendine" style={{ marginTop: 12 }}>
              <label className="teleTendina">
                <span><i className="teleTrRif" />{t("Confronta con")}</span>
                <select value={scelta?.k ?? ""} onChange={(e) => setRifK(e.target.value)}>
                  <option value="">{t("Nessuno")}</option>
                  {opzioni.map((o) => <option key={o.k} value={o.k}>{o.et} · {fmtGiro(o.tempo)}</option>)}
                </select>
              </label>
            </div>
          )}
          {curve.length > 0 && sel && (
            <div className="teleScelta">
              <span className="nn">{t("Curve di questo giro")}</span>
              <div className="filtriNote teleCurve">
                {curve.map((c) => {
                  const fine = rif.m[c.a], passata = posM != null && posM >= fine;
                  const d = passata && sel.m[0] <= rif.m[c.da] ? (tempoA(sel, fine) - tempoA(sel, rif.m[c.da])) - (tempoA(rif, fine) - tempoA(rif, rif.m[c.da])) : null;
                  return <button key={c.numero} title={c.nome || undefined} data-on="0" disabled={!passata} style={{ cursor: "default" }}>{etCurva(c)}<small data-delta={d == null ? "pari" : d > .0005 ? "perde" : d < -.0005 ? "guadagna" : "pari"}>{d == null ? "·" : segno(d, 3)}</small></button>;
                })}
              </div>
            </div>
          )}
          {sel ? (
            <>
              <BarraTracce zoom={zoom} setZoom={vaiZoom} seleziona={seleziona} setSeleziona={setSeleziona} colori={colori} scegli={scegli}
                etSel={t("Giro in corso")} etRif={scelta?.et || ""} pieno={pieno} apri={apri} chiudi={chiudi}><span className="teleBarraSpazio" /></BarraTracce>
              <Tracce sel={sel} rif={rif} da={zoom ? zoom[0] : Math.min(sel.m[0], 0)} a={zoom ? zoom[1] : lung} cursore={posM} setCursore={() => {}} curve={curve} base={rif || sel}
                onZoom={vaiZoom} seleziona={seleziona} riempi={pieno} />
              <MappaGiro sel={sel} rif={rif} curve={curve} base={rif || sel} cursore={posM} curva={null} />
            </>
          ) : <p className="nota">{u?.inPista === false || u?.box ? t("L'auto è ai box: le tracce partono appena esci in pista.") : t("In attesa dei primi metri del giro…")}</p>}
        </div>
      )}
      {v && ultimiGiri.length > 0 && (
        <>
          <div className="stit"><span>{t("Giri di questa diretta")}</span><span>{tr(v.giri.length)}</span></div>
          <div className="blocco">
            {ultimiGiri.map((g) => (
              <div className="riga teleGiro" key={g.numero}>
                <span><b>{t("Giro {0}", g.numero)}</b> <span className={g.numero === numMigliore ? "teleBest" : g.tipo === "nonvalido" ? "teleNo" : "nn"}>
                  {g.numero === numMigliore ? t("migliore") : tr(TIPI_GIRO[g.tipo] || g.tipo)}</span></span>
                <span className="mn">{fmtGiro(g.tempo)}</span>
                <span className="mn nn">{g.tipo === "valido" && migliore && g.tempo != null && g.numero !== numMigliore ? `+${num1(g.tempo - migliore.tempo)}` : ""}</span>
                <span className="nn">{g.incidenti ? `${g.incidenti}x` : ""}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <div style={{ height: 40 }} />
    </>
  );
}

function Telemetria({ perCoach = false, allievi = anyOf([]) }) {
  const [chi, setChi] = useState(""); // "" = io
  const [sessioni, setSessioni] = useState(anyOf(null));
  const [aperta, setAperta] = useState("");
  const [errore, setErrore] = useState(anyOf(null));
  const [dirette, setDirette] = useState(anyOf([]));
  const [live, setLive] = useState(anyOf(null)); // { utente_id, nome }
  useEffect(() => {
    let vivo = true, timer: any = 0;
    const giro = () => api("GET", "/api/tele/live").then((r) => vivo && setDirette(r.dirette || [])).catch(() => {})
      .finally(() => { if (vivo) timer = setTimeout(giro, 10000); });
    giro();
    return () => { vivo = false; clearTimeout(timer); };
  }, []);
  const carica = () => { setSessioni(null); api("GET", `/api/tele/sessioni${chi ? `?utente=${chi}` : ""}`).then((r) => setSessioni(r.sessioni)).catch((e) => { setErrore(e); setSessioni([]); }); };
  useEffect(() => { setAperta(""); carica(); }, [chi]);
  const nomeChi = allievi.find((a) => a.id === chi)?.nome;
  return (
    <div className={"w colonna" + (live || aperta ? " teleLargo" : "")}>
      <div className="paginaTesta"><h1 className="paginaTitolo">{t("Telemetria")}</h1><span className="paginaConta">{perCoach ? t("Le sessioni dei tuoi allievi, giro per giro") : t("Le tue sessioni di iRacing, giro per giro")}</span></div>
      {live ? <TelemetriaLive utente={live.utente_id} nome={live.mia ? "" : live.nome} indietro={() => setLive(null)} /> : aperta ? <DettaglioSessione id={aperta} indice={sessioni?.find((x) => x.id === aperta)?.indice || null} indietro={(ricarica) => { setAperta(""); if (ricarica) carica(); }} /> : (
        <>
          {perCoach && allievi.length > 0 && (
            <div className="filtriNote" style={{ marginBottom: 14 }}>
              <button data-on={!chi ? "1" : "0"} onClick={() => setChi("")}>{t("I miei giri")}</button>
              {allievi.map((a) => <button key={a.id} data-on={chi === a.id ? "1" : "0"} onClick={() => setChi(a.id)}>{a.nome}</button>)}
            </div>
          )}
          {dirette.map((x) => (
            <button key={x.utente_id} className="teleInDiretta" onClick={() => setLive(x)}>
              <i className="teleLivePt" />
              <span><b>{x.mia ? t("Sei in diretta") : t("{0} è in diretta", x.nome)}</b><small>{[x.pista, x.auto].filter(Boolean).join(" · ")}</small></span>
              <span className="teleGuarda">{t("Guarda")} →</span>
            </button>
          ))}
          {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
          <div className="stit"><span>{chi ? t("Sessioni di {0}", nomeChi || "") : t("Le tue sessioni")}</span><span>{sessioni ? tr(sessioni.length) : ""}</span></div>
          <div className="blocco">
            {!sessioni && <p className="nota" style={{ marginTop: 0 }}>{t("Caricamento…")}</p>}
            {sessioni && sessioni.length === 0 && <VuotoEsplicito>{chi
              ? t("Nessuna sessione per ora. Compaiono qui quando il pilota guida con l'app CORDA Telemetria collegata.")
              : t("Nessuna sessione per ora. Collega l'app qui sotto, poi guida in iRacing: a fine sessione i giri compaiono qui.")}</VuotoEsplicito>}
            {sessioni && sessioni.map((s) => (
              <button className="riga teleSess" key={s.id} onClick={() => setAperta(s.id)}>
                <span><b>{s.pista}</b><span className="nn">{[s.auto, dataOra(s.iniziata_il || s.creata_il)].join(" · ")}</span></span>
                <span className="teleSessCond">
                  {s.tipo && <i className="teleTipo" data-tipo={tipoSessione(s.tipo)}>{tr(tipoSessione(s.tipo))}</i>}
                  <span className="nn">{condBreve(s.condizioni).join(" · ")}</span>
                </span>
                <span className="teleSessDx"><b className="mn">{fmtGiro(s.migliore)}</b><span className="nn">{t("{0} giri", s.giri)}</span></span>
              {s.indice && (s.indice.escluso || s.indice.percentuale != null) && <span className="teleSessIx"><IndicePista ix={s.indice} /><SimboloPista ix={s.indice} /></span>}
              </button>
            ))}
          </div>
          {!chi && <CollegaApp perCoach={perCoach} />}
          <div style={{ height: 40 }} />
        </>
      )}
    </div>
  );
}

/* Admin: controllo del collegamento all'archivio file (R2). */
function VerificaArchivio() {
  const [r, setR] = useState(anyOf(null));
  const [invio, setInvio] = useState(false);
  const [errore, setErrore] = useState(anyOf(null));
  const verifica = async () => {
    setInvio(true); setErrore(null); setR(null);
    try { setR(await api("GET", "/api/admin/archivio/verifica")); } catch (e) { setErrore(e); } finally { setInvio(false); }
  };
  return (
    <>
      <div className="stit"><span>{t("Archivio file")}</span></div>
      <div className="blocco">
        <p className="nota" style={{ marginTop: 0 }}>{t("Controlla che CORDA riesca a usare lo spazio file su Cloudflare R2. Le chiavi non vengono mai mostrate.")}</p>
        {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
        {r && r.passi.map((x, i) => (
          <div className="riga" key={i} style={{ flexDirection: "column", alignItems: "stretch", gap: 4 }}>
            <span><b style={{ color: x.ok ? "var(--verde, #3ecf8e)" : "var(--rosso2)" }}>{x.ok ? "✓" : "✗"}</b> <b>{x.passo}</b></span>
            <span className="nn" style={{ overflowWrap: "anywhere" }}>{x.dettaglio}</span>
          </div>
        ))}
        <button className="b b-ghost" style={{ marginTop: 10 }} disabled={invio} onClick={verifica}>{invio ? t("Verifica in corso…") : t("Verifica archivio")}</button>
      </div>
    </>
  );
}

/* Admin: contenuti segnalati dai piloti. */
function ContenutiSegnalati({ lista, invio, azione }) {
  return (
    <>
      <div className="stit"><span>{t("Contenuti segnalati")}</span><span>{lista.length}</span></div>
      <div className="blocco">
        {lista.length === 0 && <VuotoEsplicito>{t("Nessun contenuto segnalato.")}</VuotoEsplicito>}
        {lista.map((s) => (
          <div className="riga" key={s.id} style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
            <span><b>{s.oggetto}</b> <span className="nn">· {s.post_id ? t("post") : t("file")} {t("di")} {s.coach_nome} · {t("segnalato da")} {s.autore_nome}</span></span>
            {s.dettaglio && <span className="nota" style={{ marginTop: 0, whiteSpace: "pre-wrap" }}>{String(s.dettaglio).slice(0, 400)}</span>}
            <span className="nota" style={{ marginTop: 0 }}><b>{t("Motivo:")}</b> {s.motivo}</span>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button className="b b-rosso" disabled={invio} onClick={() => azione(() => api("POST", `/api/admin/segnalazioni/${s.id}`, { corpo: { azione: "rimuovi" } }), t("Contenuto rimosso."))}>{t("Rimuovi il contenuto")}</button>
              <button className="b b-ghost" disabled={invio} onClick={() => azione(() => api("POST", `/api/admin/segnalazioni/${s.id}`, { corpo: { azione: "chiudi" } }), t("Segnalazione chiusa, contenuto lasciato."))}>{t("Va bene così")}</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/* Coach registrati in accesso anticipato: i dati fiscali si danno qui, al
   lancio, prima della verifica dei pagamenti. */
function DatiFiscaliCoach({ fatto }) {
  const [f, setF] = useState({ nome_fiscale: "", codice_fiscale: "", partita_iva: "", via: "", citta: "", cap: "", provincia: "", paese: "IT" });
  const [errore, setErrore] = useState(anyOf(null));
  const [invio, setInvio] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const campo = (k, etichetta, auto = "") => (
    <div className="campo"><label htmlFor={`df-${k}`}>{etichetta}</label>
      <input id={`df-${k}`} autoComplete={auto || undefined} value={f[k]} onChange={set(k)} /></div>
  );
  const salva = async () => {
    setErrore(null); setInvio(true);
    try {
      await api("PUT", "/api/coach-area/fiscale", { corpo: {
        nome_fiscale: f.nome_fiscale, codice_fiscale: f.codice_fiscale,
        ...(f.partita_iva.trim() ? { partita_iva: f.partita_iva.trim() } : {}),
        indirizzo: { via: f.via, citta: f.citta, cap: f.cap, ...(f.provincia.trim() ? { provincia: f.provincia } : {}) },
        paese: f.paese } });
      await fatto();
    } catch (e) { setErrore(e); } finally { setInvio(false); }
  };
  return (
    <div className="blocco">
      <p className="nota" style={{ marginTop: 0 }}>{t("Prima della verifica dei pagamenti servono i tuoi dati fiscali: servono per pagarti i compensi e per le ricevute. Non compaiono sul profilo pubblico.")}</p>
      {campo("nome_fiscale", t("Intestatario"), "name")}
      {campo("codice_fiscale", t("Codice fiscale"))}
      {campo("partita_iva", t("Partita IVA (facoltativa)"))}
      {campo("via", t("Indirizzo"), "street-address")}
      {campo("citta", t("Città"), "address-level2")}
      {campo("cap", t("CAP"), "postal-code")}
      {campo("provincia", t("Provincia"), "address-level1")}
      <div className="campo"><label htmlFor="df-paese">{t("Paese")}</label>
        <select id="df-paese" value={f.paese} onChange={set("paese")}>
          {["IT", "SM", "CH", "FR", "DE", "ES", "AT", "GB", "NL", "BE", "PT", "US"].map((c) => <option key={c} value={c}>{c}</option>)}
        </select></div>
      {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
      <button className="b b-rosso" style={{ marginTop: 10 }} disabled={invio} onClick={salva}>{invio ? t("Attendi…") : t("Salva i dati fiscali")}</button>
    </div>
  );
}

/* ------------------------- Dati di pagamento del coach -----------------------
   Il coach inserisce chi è, l'indirizzo e l'IBAN in un modulo dentro CORDA,
   con la grafica di CORDA: è il modulo incorporato di Stripe (nessun account
   Stripe da creare, nessuna password in più). I dati vanno a Stripe, mai al
   nostro server. Se il modulo non si carica (chiave pubblicabile assente,
   rete che blocca Stripe) si usa la pagina di Stripe come prima. */
const LOCALE_STRIPE = { it: "it-IT", en: "en-GB", es: "es-ES", fr: "fr-FR" };

function ModuloPagamentiCoach({ stato, aggiornato }) {
  const [fase, setFase] = useState("intro"); // intro | carico | modulo
  const [errore, setErrore] = useState(anyOf(null));
  const [invio, setInvio] = useState(false);
  const box = useRef(anyOf(null));
  const timer = useRef(anyOf(null));
  useEffect(() => () => clearTimeout(timer.current), []);

  const attivo = stato.puo_essere_liquidato;
  const pill = attivo ? ["ok", t("Attivo")]
    : !stato.account_creato ? ["da", t("Da completare")]
    : stato.verifica === "limitata" ? ["da", t("Serve un tuo intervento")]
    : ["ver", t("In verifica")];

  const paginaStripe = async () => {
    setErrore(null); setInvio(true);
    try {
      const r = await api("POST", "/api/coach-area/stripe/onboarding", { corpo: {} });
      window.location.assign(r.url);
    } catch (e) { setErrore(e); setInvio(false); }
  };
  const nonCaricato = () => {
    clearTimeout(timer.current);
    if (box.current) box.current.innerHTML = "";
    setFase("intro");
    setErrore({ cosa: "Il modulo dei pagamenti non si è caricato.", azione: "Riprova tra poco, oppure inserisci i dati sulla pagina sicura di Stripe con il pulsante qui sotto.", fallback: true });
  };
  const chiudi = async () => {
    clearTimeout(timer.current);
    if (box.current) box.current.innerHTML = "";
    setFase("intro");
    try { await api("POST", "/api/coach-area/stripe/aggiorna", { corpo: {} }); } catch { /* lo stato si aggiorna comunque col webhook */ }
    await aggiornato();
  };

  const apri = async () => {
    setErrore(null); setInvio(true);
    try {
      const r = await api("POST", "/api/coach-area/stripe/sessione", { corpo: {} });
      if (!r.incorporato) return paginaStripe();
      if (!stato.account_creato) aggiornato(); // l'account c'è adesso: lo stato passa a "In verifica"
      setFase("carico");
      // se lo script di Stripe è bloccato (rete, blocco contenuti) lo si sa subito
      const bloccato = (ev) => { if (String(ev?.reason?.message || "").includes("Connect.js")) { ev.preventDefault?.(); window.removeEventListener("unhandledrejection", bloccato); nonCaricato(); } };
      window.addEventListener("unhandledrejection", bloccato);
      setTimeout(() => window.removeEventListener("unhandledrejection", bloccato), 30000);
      const { loadConnectAndInitialize } = await import("@stripe/connect-js");
      let primo = r.client_secret;
      const istanza = loadConnectAndInitialize({
        publishableKey: r.chiave_pubblica,
        fetchClientSecret: async () => {
          if (primo) { const s = primo; primo = null; return s; }
          return (await api("POST", "/api/coach-area/stripe/sessione", { corpo: {} })).client_secret;
        },
        locale: LOCALE_STRIPE[linguaCorrente()] || "it-IT",
        fonts: [{ cssSrc: "https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;700;800&display=swap" }],
        appearance: {
          overlays: "dialog",
          variables: {
            fontFamily: "Archivo, system-ui, sans-serif", fontSizeBase: "16px", borderRadius: "6px", spacingUnit: "10px",
            colorPrimary: "#B08BFF", colorBackground: "#20242A", colorText: "#E9EBEE", colorSecondaryText: "#A3AAB4",
            colorBorder: "#4A525D", colorDanger: "#EF5A52", offsetBackgroundColor: "#181B20", formBackgroundColor: "#181B20",
            formHighlightColorBorder: "#B08BFF", formAccentColor: "#B08BFF", formPlaceholderTextColor: "#80888F",
            buttonPrimaryColorBackground: "#E9EBEE", buttonPrimaryColorBorder: "#E9EBEE", buttonPrimaryColorText: "#14161A",
            buttonSecondaryColorBackground: "#272C33", buttonSecondaryColorBorder: "#4A525D", buttonSecondaryColorText: "#E9EBEE",
            actionPrimaryColorText: "#B08BFF", actionSecondaryColorText: "#A3AAB4",
            badgeSuccessColorBackground: "rgba(76,201,138,.12)", badgeSuccessColorText: "#4CC98A", badgeSuccessColorBorder: "rgba(76,201,138,.35)",
            badgeWarningColorBackground: "rgba(242,200,75,.11)", badgeWarningColorText: "#F2C84B", badgeWarningColorBorder: "rgba(242,200,75,.35)",
            overlayBackdropColor: "rgba(10,12,15,.7)",
          },
        },
      });
      const el = istanza.create("account-onboarding");
      el.setCollectionOptions({ fields: "eventually_due", futureRequirements: "include" });
      el.setOnExit(() => { chiudi(); });
      el.setOnLoaderStart(() => { clearTimeout(timer.current); setFase("modulo"); });
      el.setOnLoadError(() => nonCaricato());
      // se Stripe non risponde (rete lenta o bloccata) non si resta sulla rotellina
      timer.current = setTimeout(nonCaricato, 20000);
      if (box.current) { box.current.innerHTML = ""; box.current.appendChild(el); }
    } catch (e) {
      clearTimeout(timer.current); setFase("intro");
      setErrore((e as any)?.cosa ? e : { cosa: "Il modulo dei pagamenti non si è caricato.", azione: "Riprova tra poco, oppure inserisci i dati sulla pagina sicura di Stripe con il pulsante qui sotto.", fallback: true });
    } finally { setInvio(false); }
  };

  const voci = [
    [t("Chi sei"), t("nome, cognome e data di nascita")],
    [t("Dove vivi"), t("l'indirizzo di residenza")],
    [t("Dove ricevi i soldi"), t("IBAN e intestatario del conto")],
    [t("Documento"), t("solo se viene richiesto")],
  ];
  return (
    <div className="blocco pagCoach">
      <div className="pagTesta">
        <b>{t("Dati di pagamento")}</b>
        <span className={`pagStato ${pill[0]}`}>{pill[1]}</span>
      </div>
      <p className="nota" style={{ marginTop: 6 }}>{tr(stato.messaggio)}</p>
      {fase === "intro" && !attivo && (
        <ol className="pagVoci">
          {voci.map(([a, b], i) => <li key={a}><span className="pagIco">{i + 1}</span><span><b>{a}</b> · {b}</span></li>)}
        </ol>
      )}
      {fase === "carico" && <p className="nota">{t("Carico il modulo sicuro…")}</p>}
      <div ref={box} className="pagModulo" hidden={fase === "intro"} />
      {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
      {fase === "intro" && (
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
          {!attivo && !errore?.fallback && <button className="b b-rosso" disabled={invio} onClick={apri}>{invio ? t("Attendi…") : stato.account_creato ? t("Continua con i dati di pagamento") : t("Inserisci i dati di pagamento")}</button>}
          {!attivo && errore?.fallback && <>
            <button className="b b-rosso" disabled={invio} onClick={apri}>{t("Riprova")}</button>
            <button className="b b-ghost" disabled={invio} onClick={paginaStripe}>{t("Apri la pagina sicura di Stripe")}</button>
          </>}
          {attivo && <button className="b b-ghost" disabled={invio} onClick={apri}>{t("Modifica IBAN o dati")}</button>}
          {stato.account_creato && <button className="b b-ghost" disabled={invio} onClick={chiudi}>{t("Aggiorna stato")}</button>}
        </div>
      )}
      <p className="pagLucchetto">🔒 {t("Dati protetti: li riceve e li custodisce Stripe, che gestisce i pagamenti di CORDA. Non devi creare un account Stripe.")}</p>
    </div>
  );
}

/* ---------------------------- Profilo del coach -----------------------------
   Stessa forma della Scheda Pilota: chi sei, cosa insegni e dove, divisi in
   sezioni, con la barra di completezza che dice cosa manca (ogni voce è un
   link alla sua sezione) e l'anteprima di come ti vedono i piloti. Le
   modifiche si salvano da sole: niente pulsante da ricordarsi di toccare.
   Un campo non valido (link sbagliato, iRating fuori scala, nessuna lingua)
   non blocca il resto: si salva tutto il resto e il campo dice cosa fare. */
const MAX_LINGUE_COACH = 10; // stesso limite del server (LingueCoaching)

function ProfiloCoach({ dati, utente, vai, aggiornaProfilo }) {
  const profilo = dati.profilo;
  const nome = utente?.nome || "";
  const [p, setP] = useState(() => ({
    bio: profilo.bio || "", vetture: profilo.vetture || [], lingue: (profilo.lingue || []).filter((k) => LINGUE_COACH.includes(k)),
    naz: profilo.nazionalita || "", ir: profilo.irating ? String(profilo.irating) : "", fascia: profilo.fascia_dichiarata || "",
    link: profilo.link_sessione || "", numero: profilo.numero || "", banda: profilo.banda || "",
  }));
  const set = (k, v) => setP((x) => ({ ...x, [k]: v }));
  const [anteprima, setAnteprima] = useState(false);
  const [stato, setStato] = useState(""); // "" | "salvo" | "salvato"
  const [errore, setErrore] = useState(anyOf(null));
  const [irAgg, setIrAgg] = useState(profilo.irating_aggiornato_il || null);

  // controlli dei singoli campi: un campo non valido resta fuori dal salvataggio
  const irN = Number(p.ir);
  const irValido = !p.ir || (irN >= 1 && irN <= 15000);
  const link = p.link.trim();
  const linkValido = link === "" || !!piattaformaDi(link);

  const corpo = () => ({
    bio: p.bio, vetture: p.vetture, fascia_dichiarata: p.fascia || null,
    numero: p.numero || null, banda: p.banda || null,
    ...(p.lingue.length ? { lingue: p.lingue } : {}),
    ...(p.naz ? { nazionalita: p.naz } : {}),
    ...(p.ir && irValido ? { irating: irN } : {}),
    ...(linkValido ? { link_sessione: link || null } : {}),
  });

  // salvataggio automatico, 700 ms dopo l'ultima modifica; se esci dalla
  // pagina prima, parte subito
  const ultimo = useRef(JSON.stringify(corpo()));
  const inAttesa = useRef(anyOf(null));
  const invia = async (c) => {
    const testo = JSON.stringify(c);
    if (testo === ultimo.current) return;
    setStato("salvo"); setErrore(null);
    try {
      await api("PUT", "/api/coach-area/profilo", { corpo: c });
      if (c.irating && c.irating !== Number(JSON.parse(ultimo.current).irating)) setIrAgg(new Date().toISOString());
      ultimo.current = testo;
      setStato("salvato");
      aggiornaProfilo?.();
    } catch (e) { setStato(""); setErrore(e); }
  };
  useEffect(() => {
    const c = corpo();
    if (JSON.stringify(c) === ultimo.current) return;
    inAttesa.current = c;
    const h = setTimeout(() => { inAttesa.current = null; invia(c); }, 700);
    return () => clearTimeout(h);
  }, [p]);
  useEffect(() => () => { if (inAttesa.current) invia(inAttesa.current); }, []);

  const toggleLingua = (k) => set("lingue", p.lingue.includes(k) ? p.lingue.filter((x) => x !== k)
    : p.lingue.length >= MAX_LINGUE_COACH ? p.lingue : [...p.lingue, k]);

  // completezza: le voci che servono ai piloti per sceglierti. Le prime tre
  // (presentazione, lingue, pacchetto) decidono se compari nell'elenco.
  const voci = [
    { id: "cp-livello", l: t("iRating"), ok: !!p.ir && irValido },
    { id: "cp-vetture", l: t("Vetture"), ok: p.vetture.length > 0 },
    { id: "cp-fascia", l: t("Fascia di allievi"), ok: !!p.fascia },
    { id: "cp-lingue", l: t("Nazionalità e lingue"), ok: !!p.naz && p.lingue.length > 0 },
    { id: "cp-link", l: t("Link delle sessioni"), ok: !!link && linkValido },
    { id: "cp-bio", l: t("Presentazione"), ok: p.bio.trim().length >= 20 },
    { id: "offerte", l: t("Pacchetto di ore"), ok: !!profilo.offerta_attiva, vai: () => vai("offerte") },
  ];
  const fatte = voci.filter((v) => v.ok).length;
  const visibile = p.bio.trim().length >= 20 && p.lingue.length > 0 && !!profilo.offerta_attiva;
  const etichettaIR = p.ir && irValido ? <EtichettaIR ir={p.ir} taglia="lg" /> : null;
  const fasciaL = FASCE.find((f) => f.k === p.fascia)?.l;

  if (anteprima)
    return (
      <div className="w colonna">
        <div className="paginaTesta"><h1 className="paginaTitolo">{t("Anteprima del tuo profilo")}</h1></div>
        <div style={{ margin: "16px 0" }}>
          <button className="b b-ghost" onClick={() => setAnteprima(false)}>{t("← Torna a modificare")}</button>
        </div>
        <div className="blocco" style={{ marginBottom: 40 }}>
          <div className="acqTesta" style={{ marginBottom: 0 }}>
            <Identita numero={p.numero} nome={nome} taglia="lg" banda={p.banda} />
            <div>
              <b style={{ fontSize: 18 }}>{nome}</b>{p.naz && <span>{" "}{bandiera(p.naz)}</span>}
              <div style={{ marginTop: 4 }}>{etichettaIR || <span className="nn">{t("iRating non indicato")}</span>}</div>
            </div>
          </div>
          <div className="stit" style={{ marginTop: 18 }}><span>{t("Vetture")}</span></div>
          <div className="chips">
            {p.vetture.length > 0 ? p.vetture.map((v) => <span className="chip" key={v}>{tr(v)}</span>)
              : <span className="nn">{t("Nessuna vettura indicata")}</span>}
          </div>
          <div className="stit" style={{ marginTop: 18 }}><span>{t("Allievi a cui si rivolge")}</span></div>
          <p className="nn">{fasciaL ? tr(fasciaL) : t("Nessuna fascia indicata")}</p>
          <div className="stit" style={{ marginTop: 18 }}><span>{t("Lingue")}</span></div>
          <div className="chips">
            {p.lingue.length > 0 ? p.lingue.map((k) => <span className="chip" key={k}>{nomeLingua(k)}</span>)
              : <span className="nn">{t("Nessuna lingua indicata")}</span>}
          </div>
          <div className="stit" style={{ marginTop: 18 }}><span>{t("Presentazione")}</span></div>
          {p.bio.trim() ? <p style={{ fontSize: 14.5, lineHeight: 1.65, whiteSpace: "pre-line" }}>{p.bio}</p>
            : <p className="nn">{t("Nessuna presentazione")}</p>}
          <p className="nota" style={{ marginTop: 20 }}>{t("Il link delle sessioni lo vedono solo i piloti che hanno prenotato con te. Email, dati fiscali e pagamenti restano privati.")}</p>
        </div>
      </div>
    );

  return (
    <div className="w colonna">
      <div className="paginaTesta">
        <h1 className="paginaTitolo">{t("Profilo")}</h1>
        <span className="paginaConta">{nome}</span>
      </div>
      <p className="nota" style={{ marginTop: 0 }}>
        {t("Chi sei, cosa insegni e dove: è quello che i piloti vedono quando scelgono il coach. Le modifiche si salvano da sole.")}
        {stato && <>{" "}<b role="status" style={{ color: stato === "salvato" ? "var(--verde)" : undefined }}>{stato === "salvo" ? t("Salvataggio…") : `✓ ${t("Salvato")}`}</b></>}
      </p>
      {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}

      <div className="completa" data-piena={fatte === voci.length ? "1" : "0"}>
        <div className="completaTesta">
          <b>{fatte === voci.length ? t("Profilo completo") : t("Profilo completo al {0}%", Math.round((fatte / voci.length) * 100))}</b>
          <button className="b b-ghost" onClick={() => { setAnteprima(true); window.scrollTo(0, 0); }}>{t("Vedi come ti vedono i piloti")}</button>
        </div>
        <div className="completaBarra" aria-hidden="true"><span style={{ width: `${(fatte / voci.length) * 100}%` }} /></div>
        {fatte < voci.length && (
          <p className="nn completaManca">{t("Manca:")}{" "}{voci.filter((v) => !v.ok).map((v, i) => (
              <React.Fragment key={v.id}>{i > 0 && " · "}
                {v.vai ? <a href="#" onClick={(e) => { e.preventDefault(); v.vai(); }}>{v.l}</a> : <a href={`#${v.id}`}>{v.l}</a>}
              </React.Fragment>
            ))}
          </p>
        )}
        {!visibile && <p className="nn" style={{ marginTop: 6 }}>{t("Compari nell'elenco dei coach quando hai una presentazione di almeno 20 caratteri, almeno una lingua e un pacchetto di ore attivo.")}</p>}
      </div>

      <div className="stit"><span>{t("Come compari")}</span></div>
      <EditorIdentita numero={p.numero} setNumero={(v) => set("numero", v)} foto={null} setFoto={anyOf(null)} nome={nome}
                      banda={p.banda} setBanda={(v) => set("banda", v)} accanto={etichettaIR} senzaFoto />

      <div className="stit" id="cp-livello"><span>{t("Il tuo livello")}</span></div>
      <div className="blocco">
        <p className="nota" style={{ marginTop: 0 }}>{t("I piloti scelgono il coach anche dal suo iRating: lo vedono accanto alla tua targa come «dichiarato». Tienilo aggiornato.")}</p>
        <div className="irDichiarato">
          <div className="campo">
            <label htmlFor="cpIr">{t("Il tuo iRating")}</label>
            <input id="cpIr" className="mn" inputMode="numeric" maxLength={5} placeholder="3500" value={p.ir}
                   onChange={(e) => set("ir", e.target.value.replace(/[^0-9]/g, "").slice(0, 5))} />
          </div>
        </div>
        {!irValido ? <p className="nota" style={{ color: "var(--ambra)" }}>{t("Scrivi un numero da 1 a 15.000, quello che vedi su iRacing.")}</p>
          : irAgg && <p className="nn">{t("Ultimo aggiornamento:")}{" "}{tr(new Date(irAgg).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" }))}</p>}
      </div>

      <div className="stit" id="cp-vetture"><span>{t("Cosa insegni")}</span></div>
      <div className="campo">
        <label htmlFor="cpVet">{t("Vetture con cui fai coaching")}</label>
        <ScegliVetture id="cpVet" value={p.vetture} onChange={(v) => set("vetture", v)} />
      </div>
      <p className="aiuto">{t("I piloti ti trovano filtrando per vettura: scegli tutte quelle che conosci bene.")}</p>

      <div className="stit" id="cp-fascia"><span>{t("A chi ti rivolgi")}</span></div>
      <div className="campo">
        <label>{t("Fascia di iRating dei tuoi allievi")}</label>
        <div className="checkgrid">
          {FASCE.map((f) => (
            <OpzioneCheck key={f.k} checked={p.fascia === f.k} onChange={() => set("fascia", p.fascia === f.k ? "" : f.k)}>{tr(f.l)}</OpzioneCheck>
          ))}
        </div>
      </div>

      <div className="stit" id="cp-lingue"><span>{t("Nazionalità e lingue")}</span></div>
      <div className="campo">
        <label htmlFor="cpNaz">{t("Nazionalità")}</label>
        <ScegliPaese id="cpNaz" value={p.naz} onChange={(v) => set("naz", v)} />
      </div>
      <div className="campo">
        <label>{t("Lingue in cui fai coaching · fino a")}{" "}{tr(MAX_LINGUE_COACH)}</label>
        <div className="checkgrid checkDue" role="group">
          {ordinaLingue().map((k) => {
            const on = p.lingue.includes(k);
            return <OpzioneCheck key={k} checked={on} disabled={!on && p.lingue.length >= MAX_LINGUE_COACH} onChange={() => toggleLingua(k)}>{nomeLingua(k)}</OpzioneCheck>;
          })}
        </div>
        <p className="nn" style={{ marginTop: 8, color: p.lingue.length ? undefined : "var(--ambra)" }}>
          {p.lingue.length === 0 ? t("Scegli almeno una lingua: senza, i piloti non ti trovano.") : t("{0}/{1} selezionate", p.lingue.length, MAX_LINGUE_COACH)}
        </p>
      </div>

      <div className="stit" id="cp-link"><span>{t("Dove fai le sessioni")}</span></div>
      <div className="campo">
        <label htmlFor="cpLink">{t("Link di Discord, Zoom o Google Meet")}</label>
        <input id="cpLink" type="url" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} value={p.link}
               placeholder="https://discord.gg/…" onChange={(e) => set("link", e.target.value)} />
        <p className="nota" style={{ marginTop: 6 }}>
          {link === "" ? t("Incolla il link fisso del tuo canale Discord, della tua stanza Zoom o di Google Meet. Lo vedono solo i piloti che hanno prenotato con te.")
            : linkValido ? <span style={{ color: "var(--verde)" }}>✓ {piattaformaDi(link)}</span>
            : <span style={{ color: "var(--ambra)" }}>{t("Serve un link https:// di Discord, Zoom o Google Meet.")}</span>}
        </p>
      </div>

      <div className="stit" id="cp-bio"><span>{t("Presentazione")}</span></div>
      <div className="campo">
        <label htmlFor="cpBio">{t("Come lavori e cosa offri")}</label>
        <textarea id="cpBio" value={p.bio} onChange={(e) => set("bio", e.target.value)} maxLength={4000}
                  placeholder={t("Es. Coach GT3 da 6 anni: lavoro su frenata, gestione gomme e passo gara, con analisi della telemetria dopo ogni sessione.")} />
        {p.bio.trim().length < 20 && <p className="nn" style={{ marginTop: 6 }}>{t("Almeno 20 caratteri: ne mancano {0}.", 20 - p.bio.trim().length)}</p>}
      </div>

      <div className="stit"><span>{t("La tua attività")}</span></div>
      <div className="metric" style={{ marginBottom: 20 }}>
        <div style={{ display: "flex", gap: 32, flexWrap: "wrap", alignItems: "baseline" }}>
          <div>
            <div className="kval" style={{ fontSize: 34 }}>{tr(dati.allievi.length)}</div>
            <div className="ccsm">{t("allievi")}</div>
          </div>
          <div>
            <div className="kval" style={{ fontSize: 20 }}>{profilo.offerta_attiva ? t("Attive") : t("Nessuna")}</div>
            <div className="ccsm">{t("offerte")}</div>
          </div>
        </div>
        <button className="b b-ghost" style={{ marginTop: 16 }} onClick={() => vai("offerte")}>{t("Vai alle tue offerte")}</button>
      </div>

      <p className="nota" style={{ marginBottom: 40 }}>{t("I piloti vedono targa, iRating, vetture, fascia, lingue, nazionalità e presentazione. Il link delle sessioni lo vedono solo i piloti che hanno prenotato con te. Email, dati fiscali e pagamenti restano privati.")}</p>
      <EliminaAccount />
    </div>
  );
}

function AreaCoachLive({ vista, setVista, utente, apriStanza }) {
  const [errore, setErrore] = useState(anyOf(null));
  const guidaCtx = React.useContext(GuidaCtx);
  const guidaVisibile = !!guidaCtx && !guidaCtx.stato.nascosta.coach && !!guidaCtx.passi.coach;
  const [salvato, setSalvato] = useState("");
  const [invio, setInvio] = useState(false);
  const [dati, setDati] = useState(anyOf(null)); // { profilo, sessioni, allievi, stripe }
  const [disp, setDisp] = useState(anyOf(null));
  const dispOrig = useRef(anyOf(null));
  const [offerte, setOfferte] = useState(anyOf(null));
  const offerteOrig = useRef(anyOf([]));
  const [promo, setPromo] = useState(anyOf(null));
  const [compensi, setCompensi] = useState(anyOf(null));
  const [allievoId, setAllievoId] = useState("");
  const [allievo, setAllievo] = useState(anyOf(null));
  const [bozzaNota, setBozzaNota] = useState("");
  const [bozzaCompito, setBozzaCompito] = useState("");
  const [misuraCompito, setMisuraCompito] = useState(anyOf(null));
  const [conv, setConv] = useState(anyOf(null));
  const [chatCon, setChatCon] = useState(anyOf(null)); // { id, nome } del pilota
  const caricaConv = () => prova(async () => setConv(await api("GET", "/api/coach-area/conversazioni")));

  const prova = async (fn, msg = "") => {
    setErrore(null); setSalvato(""); setInvio(true);
    try { const r = await fn(); if (msg) setSalvato(msg); return r; }
    catch (e) { setErrore(e); }
    finally { setInvio(false); }
  };

  const caricaBase = () => prova(async () => {
    const [profilo, sessioni, allievi, stripe] = await Promise.all([
      api("GET", "/api/coach-area/profilo"), api("GET", "/api/coach-area/sessioni"),
      api("GET", "/api/coach-area/allievi"), api("GET", "/api/coach-area/stripe"),
    ]);
    setDati({ profilo, sessioni, allievi, stripe });
  });
  const caricaDisp = () => prova(async () => {
    const d = adattaDisponibilita(await api("GET", "/api/coach-area/disponibilita"));
    dispOrig.current = d; setDisp(d);
  });
  const caricaOfferte = () => prova(async () => {
    const o = offerteDaServer(await api("GET", "/api/coach-area/offerte"));
    offerteOrig.current = o; setOfferte(o);
  });
  const caricaCompensi = () => prova(async () => setCompensi(await api("GET", "/api/coach-area/compensi")));

  useEffect(() => { caricaBase(); }, []);
  useEffect(() => {
    setAllievoId(""); setSalvato(""); setErrore(null);
    if (vista === "agenda") caricaDisp();
    if (vista === "offerte") caricaOfferte();
    if (vista === "compensi") caricaCompensi();
    if (vista === "messaggi") caricaConv();
    setChatCon(null);
    if (vista === "oggi" || vista === "allievi" || vista === "compensi") caricaBase();
  }, [vista]);
  useEffect(() => {
    if (!allievoId) { setAllievo(null); return; }
    prova(async () => setAllievo(await api("GET", `/api/coach-area/allievi/${allievoId}`)));
  }, [allievoId]);

  // ---- salvataggi: solo le differenze ----
  const salvaAgenda = () => prova(async () => {
    const o = dispOrig.current, n = disp;
    const reg = (x) => JSON.stringify(regoleVersoServer(x.regole).sort((a, b) => a.giorno - b.giorno || a.dalle - b.dalle));
    if (reg(o) !== reg(n)) await api("PUT", "/api/coach-area/disponibilita/regole", { corpo: { regole: regoleVersoServer(n.regole) } });
    const stato = (x) => { const m = new Map(); x.slotExtra.forEach((k) => m.set(k, true)); x.slotBloccati.forEach((k) => m.set(k, false)); return m; };
    const prima = stato(o), dopo = stato(n);
    for (const k of new Set([...prima.keys(), ...dopo.keys()])) {
      if (prima.get(k) === dopo.get(k)) continue;
      await api("PUT", "/api/coach-area/disponibilita/slot", { corpo: { inizio: slotVersoIso(`${k}`), aperto: dopo.has(k) ? dopo.get(k) : null } });
    }
    const st = (x) => (x.stop ? `${x.stop.da}|${x.stop.a}` : "");
    if (st(o) !== st(n)) {
      if (o.stop?.id) await api("DELETE", `/api/coach-area/sospensioni/${o.stop.id}`);
      if (n.stop) {
        const [y1, m1, g1] = n.stop.da.split("-").map(Number), [y2, m2, g2] = n.stop.a.split("-").map(Number);
        await api("POST", "/api/coach-area/sospensioni", { corpo: { dal: new Date(y1, m1 - 1, g1).toISOString(), al: new Date(y2, m2 - 1, g2 + 1).toISOString() } });
      }
    }
    const d = adattaDisponibilita(await api("GET", "/api/coach-area/disponibilita"));
    dispOrig.current = d; setDisp(d);
  }, t("Agenda salvata: i piloti vedono già i nuovi slot."));

  const salvaOfferte = () => prova(async () => {
    if (offerte.some((o) => o.ore == null || o.prezzo == null || !String(o.nome || "").trim()))
      throw { cosa: t("Alcuni pacchetti hanno campi vuoti."), azione: t("Inserisci nome, ore e prezzo per ogni pacchetto, poi salva di nuovo.") };
    const orig = new Map<string, any>(offerteOrig.current.map((o) => [o.id, o]));
    for (const o of offerte) {
      const p = orig.get(o.id);
      const cents = Math.round(Number(o.prezzo) * 100);
      if (!p) { // nuova (anche duplicata)
        const r = await api("POST", "/api/coach-area/offerte", { corpo: { nome: o.nome, ore: Number(o.ore), prezzo_cents: cents } });
        if (!o.attiva) await api("POST", `/api/coach-area/offerte/${r.id}/disattiva`);
        continue;
      }
      // un'offerta pubblicata non si modifica: se ne crea una nuova che la sostituisce
      // (chi l'ha già comprata resta alle condizioni di allora)
      if (p.nome !== o.nome || Number(p.ore) !== Number(o.ore) || Math.round(p.prezzo * 100) !== cents) {
        const r = await api("POST", "/api/coach-area/offerte", { corpo: { nome: o.nome, ore: Number(o.ore), prezzo_cents: cents, sostituisce: o.id } });
        if (!o.attiva) await api("POST", `/api/coach-area/offerte/${r.id}/disattiva`);
      } else if (p.attiva !== o.attiva) {
        await api("POST", `/api/coach-area/offerte/${o.id}/${o.attiva ? "attiva" : "disattiva"}`);
      }
    }
    const o = offerteDaServer(await api("GET", "/api/coach-area/offerte"));
    offerteOrig.current = o; setOfferte(o);
  }, t("Offerte salvate. Chi ha già comprato un pacchetto resta alle condizioni di allora."));


  const aggiungiNota = () => prova(async () => {
    await api("POST", "/api/coach-area/note", { corpo: { pilota_id: allievoId, testo: bozzaNota } });
    setBozzaNota(""); setAllievo(await api("GET", `/api/coach-area/allievi/${allievoId}`));
  }, t("Nota salvata: il pilota la vede nel suo percorso."));
  const aggiungiCompito = () => prova(async () => {
    await api("POST", "/api/coach-area/compiti", { corpo: { pilota_id: allievoId, testo: bozzaCompito, misura: misuraCompito ? { ...misuraCompito, soglia: Number(misuraCompito.soglia) } : null } });
    setBozzaCompito(""); setMisuraCompito(null); setAllievo(await api("GET", `/api/coach-area/allievi/${allievoId}`));
  }, t("Compito assegnato."));

  const eur = (c) => `${(Number(c) / 100).toFixed(2)} €`;
  const quando = (iso) => { const d = new Date(iso); return `${fmtData(dataIso(d))} · ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  const STATI = { allocata: t("Prenotata"), confermata: t("Confermata"), cancellata: t("Cancellata"), in_contestazione: t("In contestazione") };

  const testa = (titolo) => <div className="paginaTesta" style={{ marginBottom: 0 }}><h1 className="paginaTitolo">{titolo}</h1></div>;
  const avvisi = (
    <>
      {errore && <ErroreBox e={errore} onChiudi={() => setErrore(null)} />}
      {salvato && <div className="notaBox" role="status"><p>{salvato}</p></div>}
    </>
  );

  if (!dati && !errore) return <Caricamento />;

  if (chatCon) {
    const al = (dati?.allievi || []).find((a) => a.id === chatCon.id);
    return <ChatLive coachId={utente?.id} pilotaId={chatCon.id} io={utente?.id} nomeAltro={chatCon.nome} chiudi={() => { setChatCon(null); caricaConv(); }}
                     etichetta={al ? <span className="chatTarga"><Identita numero={al.numero} nome={al.nome} banda={al.banda || ""} taglia="sm" /><EtichettaIR ir={al.irating} lic={al.licenza} verificato={al.verificato} /></span> : null} />;
  }

  // ---- scheda allievo ----
  if (allievoId) {
    return (
      <div className="w">
        <button className="indietro" onClick={() => setAllievoId("")}>{t("← Torna agli allievi")}</button>
        {avvisi}
        {!allievo ? <Caricamento /> : (
          <>
            {testa(allievo.pilota?.nome)}
            <div className="allievoId"><Identita numero={allievo.pilota?.numero} nome={allievo.pilota?.nome || ""} banda={allievo.pilota?.banda || ""} taglia="lg" />
              {allievo.pilota?.irating ? <EtichettaIR ir={allievo.pilota.irating} lic={allievo.pilota.licenza} verificato={allievo.pilota.verificato} taglia="lg" />
                : <span className="nn">{t("iRating non ancora indicato dal pilota")}</span>}</div>
            <div className="stit"><span>{t("Sessioni")}</span></div>
            <div className="blocco">
              {allievo.sessioni.length === 0 && <VuotoEsplicito>{t("Nessuna sessione ancora.")}</VuotoEsplicito>}
              {allievo.sessioni.map((s) => (
                <div className="riga" key={s.id}><span>{tr(quando(s.inizio))}</span><span className="nn">{tr(STATI[s.stato] || s.stato)}</span></div>
              ))}
            </div>
            <div className="stit"><span>{t("Compiti")}</span></div>
            <div className="blocco">
              {allievo.compiti.length === 0 && <VuotoEsplicito>{t("Nessun compito assegnato.")}</VuotoEsplicito>}
              {allievo.compiti.map((c) => (
                <div className="riga" key={c.id}><span>{c.testo}{descriviMisura(c) && <span className="nn compitoMisura">📏 {descriviMisura(c)}{c.pista ? ` · ${c.pista}` : ""}</span>}</span><span className="nn">{c.fatto ? t("svolto") : t("da fare")}</span></div>
              ))}
              <div className="campo" style={{ marginTop: 12 }}>
                <label htmlFor="nuovoCompito">{t("Nuovo compito")}</label>
                <input id="nuovoCompito" value={bozzaCompito} onChange={(e) => setBozzaCompito(e.target.value)} />
              </div>
              <MisuraCompito valore={misuraCompito} cambia={setMisuraCompito} />
              <button className="b b-rosso" disabled={invio || !bozzaCompito.trim() || !misuraCompleta(misuraCompito)} onClick={aggiungiCompito}>{t("Assegna compito")}</button>
            </div>
            <div className="stit"><span>{t("Note")}</span></div>
            <div className="blocco" style={{ marginBottom: 40 }}>
              {allievo.note.length === 0 && <VuotoEsplicito>{t("Ancora nessuna nota.")}</VuotoEsplicito>}
              {allievo.note.map((n) => (
                <div className="recens" key={n.id}><div className="recmeta"><span>{tr(fmtData(dataIso(new Date(n.creata_il))))}</span>{n.argomento && <span>· {n.argomento}</span>}</div><p>{n.testo}</p></div>
              ))}
              <div className="campo" style={{ marginTop: 12 }}>
                <label htmlFor="nuovaNota">{t("Nuova nota (la vede anche il pilota)")}</label>
                <textarea id="nuovaNota" value={bozzaNota} onChange={(e) => setBozzaNota(e.target.value)} />
              </div>
              <button className="b b-rosso" disabled={invio || !bozzaNota.trim()} onClick={aggiungiNota}>{t("Salva nota")}</button>
            </div>
          </>
        )}
      </div>
    );
  }

  const ora = Date.now();
  const sessioni = dati?.sessioni || [];
  const prossime = sessioni.filter((s) => s.stato === "allocata" && new Date(s.fine).getTime() > ora).reverse();
  const candidatura = dati?.profilo?.candidatura;

  if (vista === "pagina") return <CoachPagina />;
  if (vista === "file") return <CoachFile allievi={dati?.allievi || []} />;
  if (vista === "telemetria") return <Telemetria perCoach allievi={dati?.allievi || []} />;

  if (vista === "oggi") return (
    <div className="w">
      {testa(t("Ciao {0}", utente?.nome || ""))}
      {avvisi}
      {candidatura && candidatura !== "approvata" && (
        <div className="notaBox ambra"><p><b>{t("Candidatura in revisione.")}</b>{" "}{ACCESSO_ANTICIPATO ? t("Il tuo profilo non è ancora visibile ai piloti: intanto puoi preparare presentazione, agenda e offerte.") : t("Il tuo profilo non è ancora visibile ai piloti: intanto puoi preparare agenda, offerte e verifica dei pagamenti.")}</p></div>
      )}
      {dati && candidatura === "approvata" && (!dati.profilo.bio_pronta || !dati.profilo.offerta_attiva || !(dati.profilo.lingue || []).length) && (
        <div className="notaBox ambra"><p><b>{t("I piloti non ti vedono ancora.")}</b>{" "}{t("Compari nell'elenco dei coach quando il profilo è pronto. Manca:")}{" "}
          {[!dati.profilo.bio_pronta && t("una presentazione di almeno 20 caratteri"), !(dati.profilo.lingue || []).length && t("le lingue in cui fai coaching"), !dati.profilo.offerta_attiva && t("almeno un pacchetto di ore")].filter(Boolean).join(", ")}.</p>
          <button className="b b-ghost" style={{ marginTop: 8 }} onClick={() => setVista(!dati.profilo.offerta_attiva && dati.profilo.bio_pronta ? "offerte" : "profilo")}>{t("Completa il profilo")}</button></div>
      )}
      <PrimiPassi area="coach" vai={(k) => { setVista(k); window.scrollTo(0, 0); }} />
      {dati && !dati.profilo.irating && (
        <div className="notaBox ambra"><p><b>{t("Indica il tuo iRating.")}</b>{" "}{t("I piloti scelgono il coach dal suo iRating: senza, il tuo profilo finisce in fondo all'elenco.")}</p>
          <button className="b b-ghost" style={{ marginTop: 8 }} onClick={() => setVista("profilo")}>{t("Vai al profilo")}</button></div>
      )}
      {dati && (!dati.profilo.nazionalita || !(dati.profilo.lingue || []).length) && (
        <div className="notaBox ambra"><p><b>{t("Indica nazionalità e lingue.")}</b>{" "}{t("I piloti cercano i coach anche per lingua: senza, il tuo profilo non compare in quelle ricerche.")}</p>
          <button className="b b-ghost" style={{ marginTop: 8 }} onClick={() => setVista("profilo")}>{t("Vai al profilo")}</button></div>
      )}
      {dati && !dati.profilo.link_sessione && !guidaVisibile && (
        <div className="notaBox ambra"><p><b>{t("Indica dove fai le sessioni.")}</b>{" "}{t("Aggiungi il link di Discord, Zoom o Google Meet: i piloti lo aprono da CORDA all'ora della sessione.")}</p>
          <button className="b b-ghost" style={{ marginTop: 8 }} onClick={() => setVista("profilo")}>{t("Vai al profilo")}</button></div>
      )}
      {dati && !ACCESSO_ANTICIPATO && !dati.stripe.puo_essere_liquidato && !guidaVisibile && (
        <div className="notaBox"><p>{tr(dati.stripe.messaggio)}</p><button className="b b-ghost" style={{ marginTop: 8 }} onClick={() => setVista("compensi")}>{t("Vai ai compensi")}</button></div>
      )}
      {dati && (
        <HomeNumeri voci={[
          { k: "prossima", etichetta: t("Prossima sessione"), valore: prossime[0] ? tr(quando(prossime[0].inizio)) : "—",
            nota: prossime[0] ? t("con {0}", prossime[0].pilota_nome) : t("nessuna in programma") },
          { k: "sessioni", etichetta: t("Sessioni in programma"), valore: tr(prossime.length), vai: () => setVista("agenda") },
          { k: "allievi", etichetta: t("Allievi"), valore: tr(dati.allievi.length), vai: () => setVista("allievi") },
          { k: "pagamenti", etichetta: t("Pagamenti"), valore: dati.stripe.puo_essere_liquidato ? t("Attivi") : ACCESSO_ANTICIPATO ? t("Al lancio") : t("Da completare"),
            tono: dati.stripe.puo_essere_liquidato || ACCESSO_ANTICIPATO ? "" : "ambra", vai: () => setVista("compensi") },
        ]} />
      )}
      <div className="stit"><span>{t("Prossime sessioni")}</span><span>{tr(prossime.length)}</span></div>
      <div className="blocco" style={{ marginBottom: 24 }}>
        {prossime.length === 0 && <VuotoEsplicito>{t("Nessuna sessione prenotata. Controlla che l'agenda abbia slot aperti e che ci sia almeno un'offerta attiva.")}</VuotoEsplicito>}
        {prossime.map((s) => (
          <div className="riga" key={s.id}>
            <span>{tr(quando(s.inizio))} · {s.pilota_nome}</span>
            <span style={{ display: "flex", gap: 8 }}>
              <button className="b b-ghost" onClick={() => setAllievoId(s.pilota_id)}>{t("Scheda allievo")}</button>
              <button className="b b-rosso" onClick={() => apriStanza({ id: s.id, allievoId: s.pilota_id, allievoNome: s.pilota_nome, data: dataIso(new Date(s.inizio)), orario: quando(s.inizio).split(" · ")[1],
                  inizioIso: s.inizio, fineIso: s.fine, link: dati?.profilo?.link_sessione || null, live: true })}>{t("Apri stanza")}</button>
            </span>
          </div>
        ))}
      </div>
      <HomeCartelle voci={cartelleCoach((k) => { setVista(k); window.scrollTo(0, 0); }, { allievi: dati?.allievi?.length || null })} />
      <div style={{ height: 40 }} />
    </div>
  );

  if (vista === "allievi") return (
    <div className="w">
      {testa(t("Allievi"))}
      {avvisi}
      <div className="blocco" style={{ marginBottom: 40 }}>
        {dati.allievi.length === 0 && <VuotoEsplicito>{t("Ancora nessun allievo: compaiono qui dopo il primo acquisto di ore.")}</VuotoEsplicito>}
        {dati.allievi.map((a) => (
          <div className="riga rigaAllievo" key={a.id}>
            <Identita numero={a.numero} nome={a.nome} banda={a.banda || ""} />
            <span><b>{a.nome}</b>{" "}<EtichettaIR ir={a.irating} lic={a.licenza} verificato={a.verificato} /><br /><span className="nn">{t("{0} ore disponibili", a.ore_residue)}{a.prossima_sessione ? ` · ${t("prossima")} ${quando(a.prossima_sessione)}` : ""}{a.commissione_bp != null ? ` · ${t("{0} ore svolte, commissione {1}", a.ore_svolte, pctBp(a.commissione_bp))}` : ""}</span></span>
            <button className="b b-ghost" onClick={() => setAllievoId(a.id)}>{t("Apri")}</button>
          </div>
        ))}
      </div>
    </div>
  );

  if (vista === "agenda") return (
    <>
      <div className="w">{testa(t("Agenda"))}{avvisi}</div>
      {!disp ? <Caricamento /> : (
        <>
          <CoachAgenda disponibilita={disp} setDisponibilita={setDisp}
                       prossime={prossime.map((s) => { const d = new Date(s.inizio); return { data: dataIso(d), orario: `${String(d.getHours()).padStart(2, "0")}:00`, allievoId: s.pilota_id }; })}
                       nomeAllievo={(id) => (sessioni.find((s) => s.pilota_id === id) || { pilota_nome: "—" }).pilota_nome} />
          <div className="w" style={{ margin: "0 auto 40px" }}>
            <button className="b b-rosso b-lg" style={{ width: "100%" }} disabled={invio} onClick={salvaAgenda}>{invio ? t("Salvataggio…") : t("Salva agenda")}</button>
          </div>
        </>
      )}
    </>
  );

  if (vista === "offerte") return (
    <>
      <div className="w">{testa(t("Offerte"))}{avvisi}</div>
      {!offerte ? <Caricamento /> : (
        <>
          <CoachOfferte offerte={offerte} setOfferte={setOfferte} promo={promo} setPromo={setPromo} allievi={dati.allievi} />
          <div className="w" style={{ margin: "0 auto 40px" }}>
            <p className="liveNota">{t("Commissione CORDA applicata al pagamento: {0}%. Le promozioni non sono ancora collegate al pagamento.", (COMMISSIONE_CORDA_PCT * 100).toFixed(0))}</p>
            <button className="b b-rosso b-lg" style={{ width: "100%" }} disabled={invio} onClick={salvaOfferte}>{invio ? t("Salvataggio…") : t("Salva offerte")}</button>
          </div>
        </>
      )}
    </>
  );

  // il profilo si salva da solo: dopo ogni salvataggio si rilegge solo il
  // profilo (avvisi in Home e stato dell'offerta), senza toccare i campi
  const aggiornaProfilo = () => api("GET", "/api/coach-area/profilo").then((profilo) => setDati((x) => (x ? { ...x, profilo } : x))).catch(() => {});
  if (vista === "profilo") return dati ? (
    <>
      {errore && <div className="w colonna">{avvisi}</div>}
      <ProfiloCoach dati={dati} utente={utente} vai={(k) => { setVista(k); window.scrollTo(0, 0); }} aggiornaProfilo={aggiornaProfilo} />
    </>
  ) : <div className="w colonna">{testa(t("Profilo"))}{avvisi}<Caricamento /></div>;

  if (vista === "compensi") return (
    <div className="w colonna">
      {testa(t("Compensi"))}
      {avvisi}
      <div className="stit"><span>{t("Verifica dei pagamenti")}</span></div>
      {ACCESSO_ANTICIPATO ? (
      <div className="blocco">
        <p className="nota" style={{ marginTop: 0 }}>{t("Siamo in accesso anticipato: i piloti non possono ancora comprare ore, quindi non ci sono compensi. Al lancio ti chiediamo i dati fiscali e la verifica dei pagamenti con Stripe, e ti avvisiamo via email.")}</p>
      </div>
      ) : !dati.profilo.codice_fiscale && !dati.stripe.account_creato ? (
        <DatiFiscaliCoach fatto={caricaBase} />
      ) : (
        <ModuloPagamentiCoach stato={dati.stripe} aggiornato={caricaBase} />
      )}
      <div className="stit"><span>{t("Estratto")}</span></div>
      {!compensi ? <Caricamento /> : (
        <div className="blocco" style={{ marginBottom: 40 }}>
          <div className="riga"><span>{t("Maturato (sessioni confermate)")}</span><b className="mn">{eur(compensi.maturato_cents)}</b></div>
          <div className="riga"><span>{t("Già trasferito a te")}</span><b className="mn">{eur(compensi.trasferito_cents)}</b></div>
          <div className="riga"><b>{t("In attesa di trasferimento")}</b><b className="mn" style={{ color: "var(--bianco)" }}>{eur(compensi.da_trasferire_cents)}</b></div>
          <p className="nota">{t("Il compenso matura quando la sessione è confermata e ti viene trasferito entro 3 giorni lavorativi. Dal saldo Stripe al tuo conto bancario segue il calendario dei versamenti di Stripe.")}</p>
          {compensi.movimenti.length === 0 && <VuotoEsplicito>{t("Nessun movimento ancora.")}</VuotoEsplicito>}
          {compensi.movimenti.slice(0, 50).map((m) => (
            <div className="riga" key={m.id}>
              <span>{tr(fmtData(dataIso(new Date(m.creato_il))))} · {m.tipo === "trasferimento_coach" ? t("Trasferimento") : m.tipo === "maturazione_compenso" ? t("Sessione confermata") : m.tipo}</span>
              <span className="mn">{eur(m.importo_cents)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  if (vista === "messaggi") {
    const conChat = new Set((conv || []).map((c) => c.pilota_id));
    const senza = (dati?.allievi || []).filter((a) => !conChat.has(a.id));
    return (
      <div className="w">
        {testa(t("Messaggi"))}
        {avvisi}
        {!conv ? <Caricamento /> : (
          <div className="blocco" style={{ marginBottom: 40 }}>
            {conv.length === 0 && senza.length === 0 && <VuotoEsplicito>{t("Nessuna conversazione. I piloti possono scriverti dal tuo profilo, anche prima di comprare.")}</VuotoEsplicito>}
            {conv.map((c) => (
              <div className="riga" key={c.pilota_id}>
                <span><b>{c.pilota_nome}</b>{c.dal_pilota && <span className="badge" style={{ marginLeft: 6 }}>{t("da rispondere")}</span>}<br /><span className="nn">{String(c.ultimo).slice(0, 80)}</span></span>
                <button className="b b-ghost" onClick={() => setChatCon({ id: c.pilota_id, nome: c.pilota_nome })}>{t("Apri")}</button>
              </div>
            ))}
            {senza.map((a) => (
              <div className="riga" key={a.id}>
                <span><b>{a.nome}</b> <span className="nn">· {t("nessun messaggio")}</span></span>
                <button className="b b-ghost" onClick={() => setChatCon({ id: a.id, nome: a.nome })}>{t("Scrivi")}</button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w">
      {testa(vista === "risultati" ? t("Risultati") : t("Piani"))}
      <div className="blocco" style={{ margin: "20px 0 40px" }}>
        <VuotoEsplicito>{vista === "risultati"
          ? t("I risultati dei tuoi allievi arrivano con l'integrazione iRacing, non ancora attiva.")
          : t("Gli abbonamenti Pro e Ultra non sono ancora attivi: oggi c'è solo il piano base.")}</VuotoEsplicito>
      </div>
    </div>
  );
}

/* -------------------------------- 1. DASHBOARD -------------------------------- */

function CoachOggi({
  coach, allieviAttivi, oreDi, prossime, senzaRiepilogo, aRischio, nomeAllievo,
  apriAllievo, setPreparazione, setRiepilogo, apriStanza, maturatoMese, inAttesa, inAttesaMese,
  totaleAnno, nettoAnno, compitiNonVerificati, vai = anyOf(null),
}) {
  const vicinoSoglia = totaleAnno >= SOGLIA_FISCALE_EUR * AVVISO_SOGLIA_PCT;
  const oltreLimiteFree = allieviAttivi.length > LIMITE_ALLIEVI_FREE;

  return (
    <div className="w">
      <div className="paginaTesta">
        <h1 className="paginaTitolo">{t("Home")}</h1>
        <span className="paginaConta">{tr(prossime.length)}{" "}{t("sessioni in programma")}</span>
      </div>
      {prossime.length === 0 && (
        <div className="blocco"><VuotoEsplicito>{t("Nessuna sessione prenotata. Gli allievi prenotano dagli slot che apri in Agenda.")}</VuotoEsplicito></div>
      )}
      {prossime.length > 0 && (
        <div className="torre sessLista">
          {prossime.slice(0, 4).map((s, i) => {
            const al = ALLIEVI_COACH.find((a) => a.id === s.allievoId) || {};
            return (
              <div className="sessRiga" key={s.id} data-primo={i === 0 ? "1" : "0"}>
                <Identita nome={nomeAllievo(s.allievoId)} numero={anyOf(al).pilotaDemo ? PILOTA_DEMO.numero : undefined} />
                <div className="sessInfo">
                  <b>{tr(nomeAllievo(s.allievoId))}</b>
                  <span className="ccsm mn">{tr(fmtData(s.data))} · {tr(s.orario)} · {tr(anyOf(al).auto)}{" "}{t("· 1 ora")}</span>
                </div>
                <div className="azioni">
                  <button className={i === 0 ? "b b-blu" : "b b-ghost"} onClick={() => apriStanza(s)}>{t("Apri la stanza")}</button>
                  <button className="b b-ghost" onClick={() => setPreparazione(s)}>{t("Preparazione")}{" "}<TagPiano f="preparazione" />
                  </button>
                  <button className="b b-ghost" onClick={() => apriAllievo(s.allievoId)}>{t("Allievo")}</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="stit"><span>{t("Da fare")}</span></div>
      <div className="blocco">
        <div className="riga">
          <span>{t("Sessioni senza riepilogo")}</span>
          <b className="mn" style={{ color: senzaRiepilogo.length ? "var(--ambra)" : "var(--grigio2)" }}>{tr(senzaRiepilogo.length)}</b>
        </div>
        {senzaRiepilogo.map((s) => (
          <div className="riga" key={s.id}>
            <span className="nn">{tr(nomeAllievo(s.allievoId))} · {tr(fmtData(s.data))}</span>
            <button className="apri" onClick={() => setRiepilogo(s)}>{t("Scrivi il riepilogo →")}</button>
          </div>
        ))}
        <div className="riga">
          <span>{t("Richieste in attesa")}{" "}<span className="nn">{t("· lista d'attesa")}</span></span>
          <b className="mn">{tr(LISTA_ATTESA.length)}</b>
        </div>
        <div className="riga">
          <span>{t("Compiti non ancora verificati")}</span>
          <b className="mn">{tr(compitiNonVerificati)}</b>
        </div>
      </div>

      <div className="stit"><span>{t("Allievi attivi")}</span><span>{tr(allieviAttivi.length)}{" "}{t("allievi")}</span></div>
      <div className="tab tab4">
        <div className="tabTesta">
          <span>{t("Allievo")}</span><span>{t("Ore residue")}</span><span>{t("Ultima sessione")}</span><span>{t("Prossima")}</span>
        </div>
        {allieviAttivi.map((a) => {
          const p = prossime.find((s) => s.allievoId === a.id);
          return (
            <button className="tabRiga cliccabile" key={a.id} onClick={() => apriAllievo(a.id)}>
              <span><b>{tr(a.nome)}</b> <span className="nn">· {tr(a.ir)}{" "}{t("iR")}</span></span>
              <span><i className="et">{t("Ore residue")}</i>{tr(oreDi(a))} {oreDi(a) === 1 ? t("ora") : t("ore")}</span>
              <span><i className="et">{t("Ultima sessione")}</i>{tr(fmtData(a.ultimaSessione))}</span>
              <span><i className="et">{t("Prossima")}</i>{p ? `${fmtData(p.data)} · ${p.orario}` : "—"}</span>
            </button>
          );
        })}
      </div>

      <div className="stit"><span>{t("Compensi")}</span><span>{t("agosto")}{" "}{tr(ANNO_DEMO)}</span></div>
      <div className="kpigrid">
        <div className="kbox">
          <div className="klab">{t("Maturato nel mese")}</div>
          <div className="kval">{tr(eur(maturatoMese))}</div>
          <div className="ccsm" style={{ marginTop: 6 }}>{t("lordo · netto stimato")}{" "}{tr(eur(nettoCoach(maturatoMese, PIANO_COACH_DEMO)))}{" "}{t("con commissione")}{" "}{tr(Math.round(COMMISSIONI_PIANO[PIANO_COACH_DEMO] * 100))}%
          </div>
        </div>
        <div className="kbox">
          <div className="klab">{t("In attesa di liquidazione")}</div>
          <div className="kval">{tr(eur(inAttesa))}</div>
          <div className="ccsm" style={{ marginTop: 6 }}>{t("di cui")}{" "}{tr(eur(inAttesaMese))}{" "}{t("maturati questo mese")}</div>
        </div>
        <div className="kbox">
          <div className="klab">{t("Totale")}{" "}{tr(ANNO_DEMO)}</div>
          <div className="kval">{tr(eur(totaleAnno))}</div>
          <div className="ccsm" style={{ marginTop: 6 }}>{t("netto stimato")}{" "}{tr(eur(nettoAnno))}</div>
        </div>
        <div className="kbox">
          <div className="klab">{t("Soglia fiscale")}</div>
          <div className="kval" style={{ color: vicinoSoglia ? "var(--ambra)" : "var(--bianco)" }}>
            {tr(Math.round((totaleAnno / SOGLIA_FISCALE_EUR) * 100))}%
          </div>
          <div className="ccsm" style={{ marginTop: 6 }}>{t("di")}{" "}{tr(eur(SOGLIA_FISCALE_EUR))}{" "}{t("— valore da confermare")}</div>
        </div>
      </div>

      {(aRischio.length > 0 || vicinoSoglia || oltreLimiteFree) && (
        <>
          <div className="stit"><span>{t("Avvisi")}</span></div>
          {aRischio.map((a) => (
            <div className="notaBox ambra" key={a.id}>
              <p>
                <b>{tr(a.nome)}{" "}{t("non prenota da")}{" "}{tr(settimaneDa(a.ultimaSessione))}{" "}{t("settimane.")}</b>{" "}{t("Ultima sessione il")}{" "}{tr(fmtData(a.ultimaSessione))}{t(", gli restano")}{" "}{tr(oreDi(a))} {oreDi(a) === 1 ? t("ora") : t("ore")}{t(". Un messaggio ora costa meno che riconquistarlo dopo.")}{" "}<TagPiano f="abbandono" />
              </p>
              <div className="azioni">
                <button className="b b-ghost" onClick={() => apriAllievo(a.id)}>{t("Apri la scheda")}</button>
              </div>
            </div>
          ))}
          {vicinoSoglia && (
            <div className="notaBox ambra">
              <p>
                <b>{t("Hai superato il")}{" "}{tr(Math.round(AVVISO_SOGLIA_PCT * 100))}{t("% della soglia di")}{" "}{tr(eur(SOGLIA_FISCALE_EUR))}.</b>{" "}{t("Promemoria informativo, non consulenza fiscale: oltre quella cifra la prestazione occasionale non basta più e serve la partita IVA. Il valore esatto va confermato con il tuo commercialista.")}</p>
            </div>
          )}
          {oltreLimiteFree && (
            <div className="notaBox">
              <p>{t("Hai")}{" "}{tr(allieviAttivi.length)}{" "}{t("allievi attivi: il piano Free ne prevede")}{" "}{tr(LIMITE_ALLIEVI_FREE)}{t(". In questa demo non è bloccato nulla.")}{" "}<TagPiano f="pianoLavoro" />
              </p>
            </div>
          )}
        </>
      )}
      {vai && <HomeCartelle voci={cartelleCoach(vai, { allievi: allieviAttivi.length })} />}
      <div style={{ height: 40 }} />
    </div>
  );
}

/* ------------------------------- 5. ALLIEVI ------------------------------- */

function CoachAllievi({ allievi, oreDi, prossime, compitiDi, apriAllievo, nomeAllievo }) {
  const [cerca, setCerca] = useState("");
  const q = cerca.trim().toLowerCase();
  const lista = q
    ? allievi.filter((a) => (a.nome + a.auto + a.obiettivo).toLowerCase().indexOf(q) !== -1)
    : allievi;

  return (
    <div className="w">
      <div className="stit" style={{ marginTop: 26 }}>
        <span>{t("I tuoi allievi")}</span><span>{tr(allievi.length)}{" "}{t("in totale")}</span>
      </div>
      <div className="campo">
        <label htmlFor="cercaAllievo">{t("Cerca per nome, vettura o obiettivo")}</label>
        <input id="cercaAllievo" value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder={t("es. Moretti, Ferrari, frenata")} />
      </div>

      {lista.length === 0 && <div className="blocco"><VuotoEsplicito>{t("Nessun allievo corrisponde alla ricerca.")}</VuotoEsplicito></div>}

      <div className="lista">
        {lista.map((a) => {
          const p = prossime.find((s) => s.allievoId === a.id);
          const sett = settimaneDa(a.ultimaSessione);
          const rischio = sett >= SETTIMANE_RISCHIO_ABBANDONO;
          const compiti = compitiDi(a);
          return (
            <button className="cc" key={a.id} onClick={() => apriAllievo(a.id)}>
              <div className="cctop">
                <Identita nome={a.nome} numero={a.pilotaDemo ? PILOTA_DEMO.numero : undefined} />
                <div style={{ minWidth: 0 }}>
                  <div className="ccnome">{tr(a.nome)}</div>
                  <div className="ccsub">{tr(a.ir)}{" "}{t("iR ·")}{" "}{tr(a.auto)}</div>
                </div>
              </div>
              <div className="ccmetr">
                <div>
                  <div className="ccbig">{tr(oreDi(a))}</div>
                  <div className="ccsm">{t("ore residue con te")}</div>
                </div>
                <div className="ccsm" style={{ marginLeft: "auto", textAlign: "right" }}>{t("Ultima:")}{" "}{tr(fmtData(a.ultimaSessione))}<br />{t("Prossima:")}{" "}{p ? `${fmtData(p.data)} · ${p.orario}` : t("non prenotata")}
                </div>
              </div>
              <div className="chips">
                <span className="chip">{tr(a.obiettivo)}</span>
                {compiti.filter((c) => !c.fatto).length > 0 && (
                  <span className="chip">{tr(compiti.filter((c) => !c.fatto).length)}{" "}{t("compiti aperti")}</span>
                )}
                {rischio && <span className="chip avv">{t("fermo da")}{" "}{tr(sett)}{" "}{t("settimane")}</span>}
              </div>
            </button>
          );
        })}
      </div>
      <div style={{ height: 20 }} />
    </div>
  );
}

/* ---- scheda allievo: la memoria del percorso ------------------------------
   Il punto non è "una pagina per allievo": è che ritrovare cosa gli avevo
   detto su Spa deve costare secondi, non una risalita nella chat. Per questo
   le note hanno argomento + circuito e una ricerca libera sopra. */
function CoachAllievo({
  a, chiudi, oreDi, noteAllievi, aggiungiNota, piani, setPiani, compitiDi, assegnaCompito,
  prossime, setPreparazione, setRiepilogo, apriStanza, compensiAnno, note, setNote,
}) {
  const [sezione, setSezione] = useState("percorso"); // percorso | note | piano | andamento
  const [cerca, setCerca] = useState("");
  const [filtroArg, setFiltroArg] = useState("");
  const [filtroPista, setFiltroPista] = useState("");
  const [bozzaNota, setBozzaNota] = useState({ argomento: ARGOMENTI_NOTA[0], circuito: "", testo: "" });
  const [bozzaCompito, setBozzaCompito] = useState("");

  const noteA = noteAllievi[a.id] || [];
  const piano = piani[a.id];
  const compiti = compitiDi(a);
  const prossima = prossime.find((s) => s.allievoId === a.id);
  const piste = noteA.map((n) => n.circuito).filter((v, i, arr) => v && arr.indexOf(v) === i);
  const sessioniPagate = compensiAnno.filter((k) => k.allievoId === a.id);

  const q = cerca.trim().toLowerCase();
  const noteFiltrate = noteA.filter((n) =>
    (!filtroArg || n.argomento === filtroArg) &&
    (!filtroPista || n.circuito === filtroPista) &&
    (!q || (n.testo + n.argomento + (n.circuito || "")).toLowerCase().indexOf(q) !== -1));

  const salvaNota = () => {
    const t = bozzaNota.testo.trim();
    if (!t) return;
    aggiungiNota(a, { data: dataIso(new Date()), argomento: bozzaNota.argomento, circuito: bozzaNota.circuito.trim() || null, testo: t });
    setBozzaNota({ argomento: bozzaNota.argomento, circuito: bozzaNota.circuito, testo: "" });
  };

  const salvaCompito = () => {
    const t = bozzaCompito.trim();
    if (!t) return;
    assegnaCompito(a, t, null);
    setBozzaCompito("");
  };

  const togglaTappa = (id) =>
    setPiani((prev) => ({
      ...prev,
      [a.id]: { ...prev[a.id], tappe: prev[a.id].tappe.map((t) => (t.id === id ? { ...t, fatta: !t.fatta } : t)) },
    }));

  // il coach può segnare un compito come verificato: se l'allievo è il pilota
  // della demo, la spunta è LA STESSA che lui vede nel suo percorso
  const verificaCompito = (c) => {
    if (a.pilotaDemo) setNote((prev) => prev.map((n) => (n.id === c.id ? { ...n, fatto: !n.fatto } : n)));
  };

  return (
    <div className="w">
      <button className="indietro" onClick={chiudi}>{t("← Torna agli allievi")}</button>

      <div className="rigaTop" style={{ marginTop: 6 }}>
        <Identita nome={a.nome} numero={a.pilotaDemo ? PILOTA_DEMO.numero : undefined} taglia="lg" />
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1 className="paginaTitolo">{tr(a.nome)}</h1>
          <div className="ccsm" style={{ marginTop: 6 }}>
            {tr(a.ir)}{" "}{t("iR")}{" "}<Fonte tipo="verificato" />{" "}{t("· licenza")}{" "}{tr(a.licenza)}{" "}{t("· dal")}{" "}{tr(fmtData(a.dal))}
          </div>
        </div>
        <div style={{ textAlign: "right", flex: "none" }}>
          <div className="ccbig">{tr(oreDi(a))}</div>
          <div className="ccsm">{t("ore residue con te")}</div>
        </div>
      </div>

      <div className="azioni" style={{ marginTop: 14 }}>
        {prossima && <button className="b b-blu" onClick={() => setPreparazione(prossima)}>{t("Scheda di preparazione")}{" "}<TagPiano f="preparazione" /></button>}
        {prossima && <button className="b b-ghost" onClick={() => apriStanza(prossima)}>{t("Apri la stanza")}</button>}
        <button className="b b-ghost" onClick={() => setRiepilogo({ id: `libero-${a.id}`, allievoId: a.id, data: dataIso(new Date()), orario: "—" })}>{t("Scrivi un riepilogo")}</button>
      </div>

      <div className="subnav">
        {[["percorso", t("Percorso")], ["note", t("Note")], ["piano", t("Piano e compiti")], ["andamento", t("Andamento")]].map(([k, l]) => (
          <button key={k} data-on={sezione === k ? "1" : "0"} onClick={() => setSezione(k)}>{tr(l)}</button>
        ))}
      </div>

      {sezione === "percorso" && (
        <>
          <div className="stit"><span>{t("Chi è")}</span><span>{t("dalla Scheda Pilota")}</span></div>
          <div className="blocco">
            <div className="riga"><span>{t("Obiettivo dichiarato")}</span><span>{tr(a.obiettivo)} <Fonte tipo="dichiarato" /></span></div>
            <div className="riga"><span>{t("Vettura e categoria")}</span><span>{tr(a.auto)} · {tr(a.categoria)}</span></div>
            <div className="riga"><span>{t("iRating")}</span><span>{tr(a.ir)}{" "}{t("iR")}{" "}<Fonte tipo="verificato" /></span></div>
            <div className="riga"><span>{t("Licenza")}</span><span>{tr(a.licenza)} <Fonte tipo="verificato" /></span></div>
            <div className="riga"><span>{t("Lingua e fuso")}</span><span>{tr(a.lingua)} · {tr(a.fuso)}</span></div>
            <div className="riga"><span>{t("Quando può")}</span><span>{tr(a.orari)} <Fonte tipo="dichiarato" /></span></div>
            <p className="nota">{t("Questi dati non li scrivi tu: arrivano dalla Scheda Pilota che l'allievo compila una volta sola. Quello che aggiungi tu è tutto il resto di questa pagina.")}</p>
          </div>

          <div className="stit"><span>{t("Storico sessioni")}</span><span>{tr(a.sessioni)}{" "}{t("svolte")}</span></div>
          <div className="tab tab3">
            <div className="tabTesta"><span>{t("Data")}</span><span>{t("Argomento")}</span><span>{t("Nota")}</span></div>
            {noteA.length === 0 && <VuotoEsplicito>{t("Nessuna sessione registrata con nota.")}</VuotoEsplicito>}
            {noteA.slice(0, 6).map((n) => (
              <div className="tabRiga" key={n.id}>
                <span><i className="et">{t("Data")}</i>{tr(fmtData(n.data))}</span>
                <span><i className="et">{t("Argomento")}</i>{tr(n.argomento)}{n.circuito ? ` · ${n.circuito}` : ""}</span>
                <span><i className="et">{t("Nota")}</i>{tr(n.testo)}</span>
              </div>
            ))}
          </div>
          {sessioniPagate.length > 0 && (
            <p className="nota">
              {tr(sessioniPagate.length)}{" "}{t("sessioni pagate quest'anno da questo allievo, per")}{" "}{tr(eur(sessioniPagate.reduce((s, k) => s + k.lordo, 0)))}{" "}{t("lordi.")}</p>
          )}
        </>
      )}

      {sezione === "note" && (
        <>
          <div className="stit">
            <span>{t("Note indicizzate")}{" "}<TagPiano f="noteIndicizzate" /></span><span>{tr(noteA.length)}{" "}{t("note")}</span>
          </div>
          <div className="campo">
            <label htmlFor="cercaNote">{t("Cerca dentro le note")}</label>
            <input id="cercaNote" value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder={t("es. \"gomme\", \"Spa\", \"staccata\"")} />
          </div>
          <div className="filtriNote">
            <button data-on={filtroArg === "" ? "1" : "0"} onClick={() => setFiltroArg("")}>{t("Tutti gli argomenti")}</button>
            {ARGOMENTI_NOTA.filter((x) => noteA.some((n) => n.argomento === x)).map((x) => (
              <button key={x} data-on={filtroArg === x ? "1" : "0"} onClick={() => setFiltroArg(filtroArg === x ? "" : x)}>{tr(x)}</button>
            ))}
          </div>
          {piste.length > 0 && (
            <div className="filtriNote">
              <button data-on={filtroPista === "" ? "1" : "0"} onClick={() => setFiltroPista("")}>{t("Tutti i circuiti")}</button>
              {piste.map((p) => (
                <button key={p} data-on={filtroPista === p ? "1" : "0"} onClick={() => setFiltroPista(filtroPista === p ? "" : p)}>{tr(p)}</button>
              ))}
            </div>
          )}

          <div className="blocco" style={{ marginTop: 14 }}>
            {noteFiltrate.length === 0 && <VuotoEsplicito>{t("Nessuna nota con questi filtri.")}</VuotoEsplicito>}
            {noteFiltrate.map((n) => (
              <div className="recens" key={n.id}>
                <div className="recmeta">
                  <span>{tr(fmtData(n.data))}</span>
                  <span className="origineTag coach">{tr(n.argomento)}</span>
                  {n.circuito && <span className="origineTag">{tr(n.circuito)}</span>}
                </div>
                <p>{tr(n.testo)}</p>
              </div>
            ))}
          </div>

          <div className="stit"><span>{t("Aggiungi una nota")}</span></div>
          <div className="blocco">
            <div className="campo">
              <label htmlFor="argNota">{t("Argomento")}</label>
              <select id="argNota" value={bozzaNota.argomento} onChange={(e) => setBozzaNota({ ...bozzaNota, argomento: e.target.value })}>
                {ARGOMENTI_NOTA.map((x) => <option key={x} value={x}>{tr(x)}</option>)}
              </select>
            </div>
            <div className="campo">
              <label htmlFor="pistaNota">{t("Circuito (facoltativo)")}</label>
              <input id="pistaNota" value={bozzaNota.circuito} onChange={(e) => setBozzaNota({ ...bozzaNota, circuito: e.target.value })} placeholder={t("es. Monza")} />
            </div>
            <div className="campo">
              <label htmlFor="testoNota">{t("Nota")}</label>
              <textarea id="testoNota" value={bozzaNota.testo} onChange={(e) => setBozzaNota({ ...bozzaNota, testo: e.target.value })} placeholder={t("Cosa hai visto, cosa deve provare.")} />
            </div>
            <div className="stit" style={{ marginTop: 0 }}><span>{t("Modelli riutilizzabili")}{" "}<TagPiano f="modelli" /></span></div>
            <div className="filtriNote">
              {MODELLI_NOTA.map((m) => (
                <button key={m.id} onClick={() => setBozzaNota({ argomento: m.argomento, circuito: bozzaNota.circuito, testo: m.testo })}>
                  {tr(m.titolo)}
                </button>
              ))}
            </div>
            <div className="azioni">
              <button className="b b-blu" onClick={salvaNota} disabled={!bozzaNota.testo.trim()}>{t("Salva la nota")}</button>
            </div>
          </div>
        </>
      )}

      {sezione === "piano" && (
        <>
          <div className="stit"><span>{t("Piano di lavoro")}{" "}<TagPiano f="pianoLavoro" /></span><span>{t("scadenza")}{" "}{tr(fmtData(piano.scadenza))}</span></div>
          <div className="blocco">
            <p style={{ fontSize: 15, lineHeight: 1.6 }}><b>{tr(piano.obiettivo)}</b></p>
            <div style={{ marginTop: 12 }}>
              {piano.tappe.map((t) => (
                <OpzioneCheck key={t.id} checked={t.fatta} onChange={() => togglaTappa(t.id)}>
                  <span>{tr(t.testo)}</span>
                </OpzioneCheck>
              ))}
            </div>
          </div>

          <div className="stit">
            <span>{t("Compiti fra una sessione e l'altra")}</span>
            <span>{tr(compiti.filter((c) => !c.fatto).length)}{" "}{t("aperti")}</span>
          </div>
          <div className="blocco">
            {compiti.length === 0 && <VuotoEsplicito>{t("Nessun compito assegnato.")}</VuotoEsplicito>}
            {compiti.map((c) => (
              <div className="riga" key={c.id}>
                <span style={{ minWidth: 0 }}>{tr(c.testo)}</span>
                {a.pilotaDemo ? (
                  <button className="apri" style={{ whiteSpace: "nowrap" }} onClick={() => verificaCompito(c)}>
                    {c.fatto ? t("✓ svolto") : t("non ancora svolto")}
                  </button>
                ) : (
                  <span className="nn" style={{ whiteSpace: "nowrap" }}>{c.fatto ? "svolto" : t("in attesa")}</span>
                )}
              </div>
            ))}
            <div className="campo" style={{ marginTop: 14 }}>
              <label htmlFor="nuovoCompito">{t("Assegna un compito")}</label>
              <input id="nuovoCompito" value={bozzaCompito} onChange={(e) => setBozzaCompito(e.target.value)}
                     placeholder={t("es. Dieci giri a Monza concentrandoti solo sul rilascio del freno")} />
            </div>
            <div className="azioni">
              <button className="b b-blu" onClick={salvaCompito} disabled={!bozzaCompito.trim()}>{t("Assegna")}</button>
            </div>
            {a.pilotaDemo && (
              <p className="nota">{t("Questo compito compare davvero nel percorso di")}{" "}{tr(a.nome)}{t(", come voce spuntabile: è lo stesso elenco, non una copia. Quando lo spunta, qui lo vedi segnato.")}</p>
            )}
          </div>
        </>
      )}

      {sezione === "andamento" && (
        <>
          <div className="stit"><span>{t("Andamento iRating")}{" "}<TagAnteprima /></span></div>
          <div className="blocco">
            <div className="rigaTop">
              <div>
                <div className="klab">{t("Curva iRating")}</div>
                <div className="ccsm" style={{ marginTop: 4 }}>{t("marcatore sulla prima sessione con te")}</div>
              </div>
              <Spark curva={a.curva} start={a.curvaStart} />
            </div>
            <p className="nota">{t("Segnaposto: la curva vera arriva dall'account iRacing dell'allievo, e l'integrazione non c'è ancora. Finché non c'è, questo grafico non è un risultato: è un esempio di come sarà. Non usarlo per dire a nessuno quanto è migliorato.")}</p>
          </div>
          <div className="stit"><span>{t("Gare corse dall'ultima sessione")}{" "}<TagAnteprima /></span></div>
          <div className="blocco" style={{ marginBottom: 40 }}>
            <VuotoEsplicito>{t("Nessun dato: serve l'integrazione con iRacing. Quando ci sarà, qui vedrai cosa ha corso fra una sessione e l'altra, senza doverglielo chiedere.")}</VuotoEsplicito>
          </div>
        </>
      )}
      <div style={{ height: 30 }} />
    </div>
  );
}

/* --------------------- 6. SCHEDA DI PREPARAZIONE SESSIONE ---------------------
   La funzione da mettere in evidenza nella demo: è la risposta al problema più
   sentito — arrivare alla sessione senza ricordare cosa si era deciso la volta
   prima. Si compone da sola da quello che c'è già (note, compiti, piano di
   lavoro): al coach resta da scrivere una riga, l'obiettivo di oggi. */
function CoachPreparazione({
  s, chiudi, allievi, noteAllievi, piani, compitiDi, obiettiviSessione, setObiettiviSessione,
  apriStanza, nomeAllievo,
}) {
  const a = allievi.find((x) => x.id === s.allievoId);
  const noteA = noteAllievi[a.id] || [];
  const piano = piani[a.id];
  const compiti = compitiDi(a);
  const ultima = noteA[0];
  const obiettivo = obiettiviSessione[s.id] !== undefined
    ? obiettiviSessione[s.id]
    : (ultima ? t("Riprendere: {0}", ultima.testo) : "");
  const [condivisa, setCondivisa] = useState(false);

  return (
    <div className="w">
      <button className="indietro" onClick={chiudi}>{t("← Torna indietro")}</button>
      <div className="stit" style={{ marginTop: 6 }}>
        <span>{t("Scheda di preparazione")}{" "}<TagPiano f="preparazione" /></span>
        <span>{tr(fmtData(s.data))} · {tr(s.orario)}</span>
      </div>

      <div className="blocco">
        <div className="riga"><span>{t("Allievo")}</span><span><b>{tr(a.nome)}</b> · {tr(a.ir)}{" "}{t("iR")}{" "}<Fonte tipo="verificato" /></span></div>
        <div className="riga"><span>{t("Vettura")}</span><span>{tr(a.auto)}</span></div>
        <div className="riga"><span>{t("A che punto è")}</span><span style={{ textAlign: "right" }}>{tr(piano.obiettivo)}</span></div>
        <div className="riga"><span>{t("Sessioni insieme")}</span><span>{tr(a.sessioni)}</span></div>
      </div>

      <div className="stit"><span>{t("Cosa si era deciso l'ultima volta")}</span></div>
      <div className="blocco">
        {!ultima && <VuotoEsplicito>{t("Prima sessione insieme: non c'è ancora niente da riprendere.")}</VuotoEsplicito>}
        {noteA.slice(0, 3).map((n) => (
          <div className="recens" key={n.id}>
            <div className="recmeta">
              <span>{tr(fmtData(n.data))}</span>
              <span className="origineTag coach">{tr(n.argomento)}</span>
              {n.circuito && <span className="origineTag">{tr(n.circuito)}</span>}
            </div>
            <p>{tr(n.testo)}</p>
          </div>
        ))}
      </div>

      <div className="stit"><span>{t("Compiti assegnati")}</span><span>{tr(compiti.filter((c) => c.fatto).length)}{" "}{t("su")}{" "}{tr(compiti.length)}{" "}{t("svolti")}</span></div>
      <div className="blocco">
        {compiti.length === 0 && <VuotoEsplicito>{t("Nessun compito assegnato dopo l'ultima sessione.")}</VuotoEsplicito>}
        {compiti.map((c) => (
          <div className="riga" key={c.id}>
            <span style={{ minWidth: 0 }}>{tr(c.testo)}</span>
            <span className="mn" style={{ color: c.fatto ? "var(--verde)" : "var(--ambra)", whiteSpace: "nowrap" }}>
              {c.fatto ? "svolto" : t("non svolto")}
            </span>
          </div>
        ))}
      </div>

      <div className="stit"><span>{t("Cosa è successo nel frattempo")}{" "}<TagAnteprima /></span></div>
      <div className="blocco">
        <VuotoEsplicito>{t("Gare corse fra le due sessioni: servirà l'integrazione con iRacing. Oggi, se vuoi saperlo, devi ancora chiederglielo.")}</VuotoEsplicito>
      </div>

      <div className="stit"><span>{t("Obiettivo di oggi")}</span></div>
      <div className="blocco">
        <div className="campo">
          <label htmlFor="obiettivoOggi">{t("Lo decidi tu, la scheda propone")}</label>
          <textarea id="obiettivoOggi" value={obiettivo}
                    onChange={(e) => setObiettiviSessione((prev) => ({ ...prev, [s.id]: e.target.value }))}
                    placeholder={t("Su cosa lavorate oggi.")} />
        </div>
        <div className="azioni">
          <button className="b b-blu" onClick={() => setCondivisa(true)}>{t("Condividi con l'allievo")}</button>
          <button className="b b-ghost" onClick={() => apriStanza(s)}>{t("Apri la stanza")}</button>
        </div>
        {condivisa && (
          <div className="notaBox" style={{ marginTop: 12 }}>
            <p>
              <b>{t("Scheda condivisa con")}{" "}{tr(a.nome)}.</b>{" "}{t("La vede nel suo percorso: arrivate in due sapendo cosa si fa, che è il punto di tutta questa pagina.")}</p>
          </div>
        )}
      </div>
      <div style={{ height: 40 }} />
    </div>
  );
}

/* ------------------------- 7. RIEPILOGO POST-SESSIONE ------------------------- */

function CoachRiepilogo({
  s, chiudi, allievi, obiettiviSessione, riepiloghi, setRiepiloghi, aggiungiNota,
  assegnaCompito, noteAllievi,
}) {
  const a = allievi.find((x) => x.id === s.allievoId);
  const noteA = noteAllievi[a.id] || [];
  const suggerito = obiettiviSessione[s.id] || (noteA[0] ? noteA[0].testo : "");
  const salvato = riepiloghi[s.id];
  const [fatto, setFatto] = useState(suggerito);
  const [migliorare, setMigliorare] = useState("");
  const [compito, setCompito] = useState("");
  const [argomento, setArgomento] = useState(noteA[0] ? noteA[0].argomento : ARGOMENTI_NOTA[0]);
  const [circuito, setCircuito] = useState(noteA[0] ? (noteA[0].circuito || "") : "");

  const invia = () => {
    setRiepiloghi((prev) => ({ ...prev, [s.id]: { fatto, migliorare, compito } }));
    if (fatto.trim()) aggiungiNota(a, { data: s.data, argomento, circuito: circuito.trim() || null, testo: fatto.trim() });
    if (migliorare.trim()) aggiungiNota(a, { data: s.data, argomento, circuito: circuito.trim() || null, testo: migliorare.trim() });
    if (compito.trim()) assegnaCompito(a, compito.trim(), circuito.trim() || null);
  };

  if (salvato)
    return (
      <div className="w">
        <div className="ok" style={{ marginTop: 26 }}>
          <h2 style={{ fontSize: 22, color: "var(--verde)" }}>{t("Riepilogo inviato a")}{" "}{tr(a.nome)}</h2>
          <p style={{ marginTop: 10, fontSize: 14.5, lineHeight: 1.6 }}>{t("Le note sono finite nell'archivio dell'allievo, il compito nel suo percorso, e la prossima scheda di preparazione parte già da qui. Niente da ricopiare.")}</p>
        </div>
        <div className="blocco">
          <div className="riga"><span>{t("Note aggiunte all'archivio")}</span><b className="mn" style={{ color: "var(--verde)" }}>{(salvato.fatto ? 1 : 0) + (salvato.migliorare ? 1 : 0)}</b></div>
          <div className="riga"><span>{t("Compito assegnato")}</span><b className="mn" style={{ color: "var(--verde)" }}>{salvato.compito ? t("sì") : "no"}</b></div>
        </div>
        <div className="azioni" style={{ margin: "20px 0 40px" }}>
          <button className="b b-ghost" onClick={chiudi}>{t("Torna indietro")}</button>
        </div>
      </div>
    );

  return (
    <div className="w">
      <button className="indietro" onClick={chiudi}>{t("← Torna indietro")}</button>
      <div className="stit" style={{ marginTop: 6 }}>
        <span>{t("Riepilogo della sessione")}{" "}<TagPiano f="riepilogo" /></span>
        <span>{tr(a.nome)} · {tr(fmtData(s.data))}</span>
      </div>

      <div className="blocco">
        <p className="nota" style={{ marginTop: 0 }}>{t("Precompilato dall'obiettivo che avevi messo nella scheda di preparazione. Correggi e invia: tre righe, non un tema.")}</p>
        <div className="campo" style={{ marginTop: 14 }}>
          <label htmlFor="rFatto">{t("Cosa avete fatto")}</label>
          <textarea id="rFatto" value={fatto} onChange={(e) => setFatto(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="rMigliorare">{t("Cosa deve migliorare")}</label>
          <textarea id="rMigliorare" value={migliorare} onChange={(e) => setMigliorare(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="rCompito">{t("Compito per la prossima volta")}</label>
          <input id="rCompito" value={compito} onChange={(e) => setCompito(e.target.value)}
                 placeholder={t("es. Venti giri a Monza guardando solo il rilascio del freno")} />
        </div>

        <div className="stit" style={{ marginTop: 6 }}><span>{t("Modelli")}{" "}<TagPiano f="modelli" /></span></div>
        <div className="filtriNote">
          {MODELLI_NOTA.map((m) => (
            <button key={m.id} onClick={() => { setMigliorare(m.testo); setArgomento(m.argomento); }}>{tr(m.titolo)}</button>
          ))}
        </div>

        <div className="campiAffiancati">
          <div className="campo">
            <label htmlFor="rArg">{t("Argomento (per l'indice delle note)")}</label>
            <select id="rArg" value={argomento} onChange={(e) => setArgomento(e.target.value)}>
              {ARGOMENTI_NOTA.map((x) => <option key={x} value={x}>{tr(x)}</option>)}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="rPista">{t("Circuito")}</label>
            <input id="rPista" value={circuito} onChange={(e) => setCircuito(e.target.value)} placeholder={t("es. Monza")} />
          </div>
        </div>

        <div className="azioni">
          <button className="b b-blu b-lg" onClick={invia} disabled={!fatto.trim() && !migliorare.trim()}>{t("Invia il riepilogo")}</button>
        </div>
      </div>
      <div style={{ height: 40 }} />
    </div>
  );
}

/* -------------------------------- 3. AGENDA -------------------------------- */

function CoachAgenda({ disponibilita, setDisponibilita, prossime, nomeAllievo }) {
  const [settimana, setSettimana] = useState(() => lunediDellaSettimana(new Date()));
  const [nuovaRegola, setNuovaRegola] = useState({ giorni: anyOf([]), da: 21, a: 23 });
  const [stopDa, setStopDa] = useState("");
  const [stopA, setStopA] = useState("");
  const [sincro, setSincro] = useState(false);

  const giorni = anyOf([]);
  for (let i = 0; i < 7; i++) giorni.push(addGiorni(settimana, i));
  const ORE = anyOf([]);
  for (let o = ORA_CALENDARIO_INIZIO; o < ORA_CALENDARIO_FINE; o++) ORE.push(o);

  const togglaGiornoRegola = (g) =>
    setNuovaRegola((prev) => ({
      ...prev,
      giorni: prev.giorni.indexOf(g) !== -1 ? prev.giorni.filter((x) => x !== g) : [...prev.giorni, g],
    }));

  const aggiungiRegola = () => {
    if (nuovaRegola.giorni.length === 0 || nuovaRegola.a <= nuovaRegola.da) return;
    setDisponibilita((prev) => ({
      ...prev,
      regole: [...prev.regole, { id: `r-${Date.now()}`, giorni: nuovaRegola.giorni, da: nuovaRegola.da, a: nuovaRegola.a, attiva: true }],
    }));
    setNuovaRegola({ giorni: anyOf([]), da: 21, a: 23 });
  };

  const togglaRegola = (id) =>
    setDisponibilita((prev) => ({ ...prev, regole: prev.regole.map((r) => (r.id === id ? { ...r, attiva: !r.attiva } : r)) }));
  const eliminaRegola = (id) =>
    setDisponibilita((prev) => ({ ...prev, regole: prev.regole.filter((r) => r.id !== id) }));

  // clic su uno slot: se è aperto lo blocca, se è chiuso lo apre — le due
  // liste (extra/bloccati) restano sempre esclusive fra loro
  const clickSlot = (giornoJs, ora) => {
    const k = chiaveSlot(dataIso(giornoJs), ora);
    const aperto = slotApertoDaRegole(disponibilita, giornoJs, ora);
    setDisponibilita((prev) => ({
      ...prev,
      slotExtra: aperto ? prev.slotExtra.filter((x) => x !== k) : [...prev.slotExtra.filter((x) => x !== k), k],
      slotBloccati: aperto ? [...prev.slotBloccati.filter((x) => x !== k), k] : prev.slotBloccati.filter((x) => x !== k),
    }));
  };

  const impostaStop = () => {
    if (!stopDa || !stopA || stopA < stopDa) return;
    setDisponibilita((prev) => ({ ...prev, stop: { da: stopDa, a: stopA } }));
  };

  const slotAperti = giorni.reduce((n, g) => n + ORE.filter((o) => slotApertoDaRegole(disponibilita, g, o)).length, 0);

  return (
    <div className="w">
      <div className="stit" style={{ marginTop: 26 }}>
        <span>{t("Regole ricorrenti")}{" "}<TagPiano f="regoleRicorrenti" /></span>
        <span>{t("ogni slot vale 1 ora")}</span>
      </div>
      <div className="blocco">
        {disponibilita.regole.length === 0 && <VuotoEsplicito>{t("Nessuna regola: nessuno slot prenotabile.")}</VuotoEsplicito>}
        {disponibilita.regole.map((r) => (
          <div className="riga" key={r.id}>
            <span style={{ minWidth: 0 }}>
              {r.giorni.map(tr).join(", ")} · {tr(String(r.da).padStart(2, "0"))}:00–{tr(String(r.a).padStart(2, "0"))}:00
              {!r.attiva && <span className="nn">{" "}{t("· sospesa")}</span>}
            </span>
            <span style={{ display: "flex", gap: 12, flex: "none" }}>
              <button className="apri" onClick={() => togglaRegola(r.id)}>{r.attiva ? t("Sospendi") : t("Riattiva")}</button>
              <button className="apri apriDistr" onClick={() => eliminaRegola(r.id)}>{t("Elimina")}</button>
            </span>
          </div>
        ))}

        <div className="stit" style={{ marginTop: 18 }}><span>{t("Aggiungi una regola")}</span></div>
        <div className="campo">
          <label>{t("Giorni")}</label>
          <div className="checkgrid">
            {GIORNI_SETTIMANA.map((g) => (
              <OpzioneCheck key={g} checked={nuovaRegola.giorni.indexOf(g) !== -1} onChange={() => togglaGiornoRegola(g)}>
                <span>{tr(g)}</span>
              </OpzioneCheck>
            ))}
          </div>
        </div>
        <div className="campiAffiancati">
          <div className="campo">
            <label htmlFor="regolaDa">{t("Dalle")}</label>
            <select id="regolaDa" value={nuovaRegola.da} onChange={(e) => setNuovaRegola({ ...nuovaRegola, da: Number(e.target.value) })}>
              {ORE.map((o) => <option key={o} value={o}>{tr(String(o).padStart(2, "0"))}:00</option>)}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="regolaA">{t("Alle")}</label>
            <select id="regolaA" value={nuovaRegola.a} onChange={(e) => setNuovaRegola({ ...nuovaRegola, a: Number(e.target.value) })}>
              {ORE.concat([ORA_CALENDARIO_FINE]).map((o) => <option key={o} value={o}>{tr(String(o).padStart(2, "0"))}:00</option>)}
            </select>
          </div>
        </div>
        <div className="azioni">
          <button className="b b-blu" onClick={aggiungiRegola} disabled={nuovaRegola.giorni.length === 0 || nuovaRegola.a <= nuovaRegola.da}>{t("Aggiungi la regola")}</button>
        </div>
      </div>

      <div className="stit">
        <span>{t("Slot della settimana")}</span>
        <span>{tr(slotAperti)}{" "}{t("aperti")}</span>
      </div>
      <div className="azioni" style={{ marginBottom: 12 }}>
        <button className="b b-ghost" onClick={() => setSettimana(addGiorni(settimana, -7))}>{t("← Settimana precedente")}</button>
        <button className="b b-ghost" onClick={() => setSettimana(addGiorni(settimana, 7))}>{t("Settimana successiva →")}</button>
      </div>
      <p className="nota" style={{ marginTop: 0 }}>{t("Tocca uno slot per aprirlo o chiuderlo a mano, oltre alle regole. Quello che vedi qui è esattamente quello che l'allievo trova nel suo calendario di allocazione: non sono due calendari, è lo stesso.")}</p>
      <div className="agendaCoach">
        {giorni.map((g) => (
          <div className="agendaCol" key={dataIso(g)}>
            <div className="agendaTesta">
              {tr(GIORNI_SETTIMANA[(g.getDay() + 6) % 7])} <span className="nn">{tr(g.getDate())}</span>
            </div>
            {ORE.map((o) => {
              const aperto = slotApertoDaRegole(disponibilita, g, o);
              const passato = slotPassato(g, o);
              const occupato = prossime.some((p) => p.data === dataIso(g) && p.orario.slice(0, 2) === String(o).padStart(2, "0"));
              return (
                <button key={o} className="agendaSlot" disabled={passato}
                        data-stato={passato ? "passato" : occupato ? "occupato" : aperto ? "aperto" : "chiuso"}
                        onClick={() => clickSlot(g, o)}
                        aria-label={t("{0}:00 del {1}", String(o).padStart(2, "0"), dataIso(g))}>
                  {tr(String(o).padStart(2, "0"))}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="legenda">
        <span><i data-stato="aperto" />{" "}{t("aperto")}</span>
        <span><i data-stato="occupato" />{" "}{t("prenotato")}</span>
        <span><i data-stato="chiuso" />{" "}{t("chiuso")}</span>
        <span><i data-stato="passato" />{" "}{t("passato")}</span>
      </div>

      <div className="stit"><span>{t("Periodo di indisponibilità")}</span><span>{t("ferie, pausa")}</span></div>
      <div className="blocco">
        {disponibilita.stop ? (
          <>
            <div className="riga">
              <span>{t("Prenotazioni sospese")}</span>
              <span className="mn" style={{ color: "var(--ambra)" }}>{t("dal")}{" "}{tr(fmtData(disponibilita.stop.da))}{" "}{t("al")}{" "}{tr(fmtData(disponibilita.stop.a))}
              </span>
            </div>
            <p className="nota">{t("Le sessioni già prenotate restano: un periodo di stop blocca le nuove prenotazioni, non cancella gli impegni presi.")}</p>
            <div className="azioni">
              <button className="b b-ghost" onClick={() => setDisponibilita((prev) => ({ ...prev, stop: null }))}>{t("Rimuovi")}</button>
            </div>
          </>
        ) : (
          <>
            <div className="campiAffiancati">
              <div className="campo">
                <label htmlFor="stopDa">{t("Dal")}</label>
                <input id="stopDa" type="date" value={stopDa} onChange={(e) => setStopDa(e.target.value)} />
              </div>
              <div className="campo">
                <label htmlFor="stopA">{t("Al")}</label>
                <input id="stopA" type="date" value={stopA} onChange={(e) => setStopA(e.target.value)} />
              </div>
            </div>
            <div className="azioni">
              <button className="b b-blu" onClick={impostaStop} disabled={!stopDa || !stopA || stopA < stopDa}>{t("Sospendi le prenotazioni")}</button>
            </div>
          </>
        )}
      </div>

      <div className="stit"><span>{t("Calendario personale")}{" "}<TagAnteprima /> <TagPiano f="sincroCalendario" /></span></div>
      <div className="blocco" style={{ marginBottom: 40 }}>
        {!sincro ? (
          <>
            <p style={{ fontSize: 14.5, lineHeight: 1.6 }}>{t("Collegando Google Calendar o Outlook, gli impegni che hai già chiudono da soli gli slot qui dentro: niente doppia prenotazione perché avevi dimenticato una cena.")}</p>
            <div className="azioni">
              <button className="b b-ghost" onClick={() => setSincro(true)}>{t("Collega Google Calendar")}</button>
              <button className="b b-ghost" onClick={() => setSincro(true)}>{t("Collega Outlook")}</button>
            </div>
          </>
        ) : (
          <div className="notaBox ambra">
            <p>
              <b>{t("Non è ancora attivo.")}</b>{" "}{t("Il flusso di collegamento è quello che vedi, ma la sincronizzazione vera non è realizzata: preferiamo dirtelo qui piuttosto che fartelo scoprire con una sessione doppia in calendario.")}</p>
            <div className="azioni">
              <button className="b b-ghost" onClick={() => setSincro(false)}>{t("Ho capito")}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* Campo numerico: si può svuotare e lasciare vuoto (passa fuori null, e chi
   lo usa blocca il salvataggio finché non è compilato). Un numero fuori dai
   limiti viene riportato entro min e max uscendo dal campo. Accetta la virgola. */
function CampoNumero({ id, valore, min = 0, max = Infinity, intero = false, onValore }) {
  const [testo, setTesto] = useState(String(valore ?? ""));
  const [attivo, setAttivo] = useState(false);
  useEffect(() => { if (!attivo) setTesto(String(valore ?? "")); }, [valore, attivo]);
  const leggi = (txt) => {
    const n = Number(String(txt).trim().replace(",", "."));
    return String(txt).trim() === "" || !Number.isFinite(n) ? null : n;
  };
  return (
    <input id={id} type="text" inputMode={intero ? "numeric" : "decimal"} value={testo}
           onFocus={() => setAttivo(true)}
           onChange={(e) => {
             const v = e.target.value;
             if (!/^[0-9]*([.,][0-9]{0,2})?$/.test(v) || (intero && /[.,]/.test(v))) return;
             setTesto(v);
             const n = leggi(v);
             if (n === null) onValore(null);
             else if (n >= min && n <= max) onValore(n);
           }}
           onBlur={() => {
             setAttivo(false);
             const n = leggi(testo);
             if (n === null) { setTesto(""); return; }
             const ok = Math.min(max, Math.max(min, intero ? Math.round(n) : n));
             if (ok !== valore) onValore(ok);
             setTesto(String(ok));
           }} />
  );
}

/* ------------------------------ 4. OFFERTE DI ORE ------------------------------ */

function CoachOfferte({ offerte, setOfferte, promo, setPromo, allievi }) {
  const [bozza, setBozza] = useState({ nome: "", ore: 4, prezzo: 170 });
  const [nuovaPromo, setNuovaPromo] = useState({ tipo: "sconto", valore: 15, fino: "", allievoId: "" });

  const aggiorna = (id, campo, valore) =>
    setOfferte((prev) => prev.map((o) => (o.id === id ? { ...o, [campo]: valore } : o)));
  const sposta = (i, d) =>
    setOfferte((prev) => {
      const n = prev.slice();
      const j = i + d;
      if (j < 0 || j >= n.length) return prev;
      const t = n[i]; n[i] = n[j]; n[j] = t;
      return n;
    });
  const duplica = (o) =>
    setOfferte((prev) => [...prev, { ...o, id: `o-${Date.now()}`, nome: t("{0} (copia)", o.nome), attiva: false }]);
  const crea = () => {
    if (!bozza.nome.trim() || bozza.ore == null || bozza.prezzo == null || bozza.ore < 1 || bozza.prezzo <= 0) return;
    setOfferte((prev) => [...prev, { id: `o-${Date.now()}`, nome: bozza.nome.trim(), ore: Number(bozza.ore), prezzo: Number(bozza.prezzo), attiva: true }]);
    setBozza({ nome: "", ore: 4, prezzo: 170 });
  };

  const commissione = COMMISSIONI_PIANO[PIANO_COACH_DEMO];

  return (
    <div className="w">
      <div className="stit" style={{ marginTop: 26 }}>
        <span>{t("Pacchetti di ore")}</span><span>{t("quello che vendi è il pacchetto")}</span>
      </div>
      <p className="nota" style={{ marginTop: 0 }}>{t("Il prezzo orario è un'informazione, non il prodotto: l'allievo compra un pacchetto, e le ore valgono solo con te. Ogni ora prenotata scala 1 ora dal suo portafoglio.")}</p>
      {modoLive && COMMISSIONE_SCAGLIONI.length > 1 && (
        <div className="notaBox" style={{ marginBottom: 14 }}>
          <p><b>{t("La commissione scende con ogni allievo che resta con te.")}</b>{" "}{t("Si contano le ore svolte con lo stesso allievo: {0}.", testoScaglioni())}</p>
        </div>
      )}

      {offerte.map((o, i) => {
        const completa = o.ore != null && o.prezzo != null;
        const orario = completa ? o.prezzo / o.ore : 0;
        const netto = completa ? nettoCoach(o.prezzo, PIANO_COACH_DEMO) : 0;
        return (
          <div className="blocco" key={o.id} style={{ marginBottom: 12, opacity: o.attiva ? 1 : 0.62 }}>
            <div className="campiAffiancati">
              <div className="campo">
                <label htmlFor={`nome-${o.id}`}>{t("Nome")}</label>
                <input id={`nome-${o.id}`} value={o.nome} onChange={(e) => aggiorna(o.id, "nome", e.target.value)} />
              </div>
              <div className="campo">
                <label htmlFor={`ore-${o.id}`}>{t("Ore")}</label>
                <CampoNumero id={`ore-${o.id}`} valore={o.ore} min={1} max={TETTO_ORE_MENSILI} intero onValore={(n) => aggiorna(o.id, "ore", n)} />
              </div>
              <div className="campo">
                <label htmlFor={`prezzo-${o.id}`}>{t("Prezzo totale (€)")}</label>
                <CampoNumero id={`prezzo-${o.id}`} valore={o.prezzo} min={1} onValore={(n) => aggiorna(o.id, "prezzo", n)} />
              </div>
            </div>
            <div className="riga"><span>{t("Prezzo orario implicito")}</span><b className="mn">{completa ? <>{tr(eur(orario))}{" "}{t("/ ora")}</> : "—"}</b></div>
            <div className="riga"><span>{t("Commissione CORDA (")}{tr(Math.round(commissione * 100))}%)</span><span className="mn">{completa ? <>− {tr(eur(o.prezzo - netto))}</> : "—"}</span></div>
            <div className="riga"><span>{t("Netto per te")}</span><b className="mn" style={{ color: "var(--verde)" }}>{completa ? tr(eur(netto)) : "—"}</b></div>
            {modoLive && COMMISSIONE_SCAGLIONI.length > 1 && (
              <div className="riga"><span>{t("Netto con un allievo oltre {0} ore", COMMISSIONE_SCAGLIONI[COMMISSIONE_SCAGLIONI.length - 1].da_ore)}</span>
                <b className="mn" style={{ color: "var(--verde)" }}>{completa ? tr(eur(o.prezzo * (1 - COMMISSIONE_SCAGLIONI[COMMISSIONE_SCAGLIONI.length - 1].bp / 10000))) : "—"}</b></div>
            )}
            {!completa && <p className="nota" style={{ color: "var(--ambra)" }}>{t("Inserisci ore e prezzo per salvare questo pacchetto.")}</p>}
            <div className="azioni">
              <button className="b b-ghost" onClick={() => aggiorna(o.id, "attiva", !o.attiva)}>{o.attiva ? t("Disattiva") : t("Attiva")}</button>
              <button className="b b-ghost" onClick={() => duplica(o)}>{t("Duplica")}</button>
              <button className="b b-ghost" onClick={() => sposta(i, -1)} disabled={i === 0}>{t("↑ Su")}</button>
              <button className="b b-ghost" onClick={() => sposta(i, 1)} disabled={i === offerte.length - 1}>{t("↓ Giù")}</button>
            </div>
          </div>
        );
      })}

      <div className="stit"><span>{t("Nuovo pacchetto")}</span></div>
      <div className="blocco">
        <div className="campiAffiancati">
          <div className="campo">
            <label htmlFor="nuovoNome">{t("Nome descrittivo")}</label>
            <input id="nuovoNome" value={bozza.nome} onChange={(e) => setBozza({ ...bozza, nome: e.target.value })} placeholder={t("es. Preparazione gara")} />
          </div>
          <div className="campo">
            <label htmlFor="nuovoOre">{t("Ore")}</label>
            <CampoNumero id="nuovoOre" valore={bozza.ore} min={1} max={TETTO_ORE_MENSILI} intero onValore={(n) => setBozza((b) => ({ ...b, ore: n }))} />
          </div>
          <div className="campo">
            <label htmlFor="nuovoPrezzo">{t("Prezzo totale (€)")}</label>
            <CampoNumero id="nuovoPrezzo" valore={bozza.prezzo} min={1} onValore={(n) => setBozza((b) => ({ ...b, prezzo: n }))} />
          </div>
        </div>
        <div className="azioni">
          <button className="b b-blu" onClick={crea} disabled={!bozza.nome.trim() || bozza.ore == null || bozza.prezzo == null}>{t("Crea il pacchetto")}</button>
        </div>
      </div>

      {/* promozioni e lista d'attesa non sono ancora sul server: nella versione
          collegata non si mostrano, per non far credere che funzionino */}
      {!modoLive && <>
      <div className="stit"><span>{t("Promozioni")}{" "}<TagPiano f="promozioni" /></span></div>
      <div className="blocco">
        {promo ? (
          <>
            <div className="riga">
              <span>{t("Attiva")}</span>
              <span className="mn" style={{ color: "var(--verde)" }}>
                {promo.tipo === "sconto" ? t("−{0}% fino al {1}", promo.valore, promo.fino ? fmtData(promo.fino) : "—") : t("riservata a {0}", (allievi.find((a) => a.id === promo.allievoId) || {}).nome)}
              </span>
            </div>
            <div className="azioni"><button className="b b-ghost" onClick={() => setPromo(null)}>{t("Termina la promozione")}</button></div>
          </>
        ) : (
          <>
            <div className="campo">
              <label htmlFor="tipoPromo">{t("Tipo")}</label>
              <select id="tipoPromo" value={nuovaPromo.tipo} onChange={(e) => setNuovaPromo({ ...nuovaPromo, tipo: e.target.value })}>
                <option value="sconto">{t("Sconto a tempo su tutti i pacchetti")}</option>
                <option value="riservata">{t("Pacchetto riservato a un singolo allievo")}</option>
              </select>
            </div>
            {nuovaPromo.tipo === "sconto" ? (
              <div className="campiAffiancati">
                <div className="campo">
                  <label htmlFor="valPromo">{t("Sconto (%)")}</label>
                  <CampoNumero id="valPromo" valore={nuovaPromo.valore} min={1} max={50} intero onValore={(n) => setNuovaPromo((p) => ({ ...p, valore: n }))} />
                </div>
                <div className="campo">
                  <label htmlFor="finoPromo">{t("Fino al")}</label>
                  <input id="finoPromo" type="date" value={nuovaPromo.fino} onChange={(e) => setNuovaPromo({ ...nuovaPromo, fino: e.target.value })} />
                </div>
              </div>
            ) : (
              <div className="campo">
                <label htmlFor="allievoPromo">{t("Allievo")}</label>
                <select id="allievoPromo" value={nuovaPromo.allievoId} onChange={(e) => setNuovaPromo({ ...nuovaPromo, allievoId: e.target.value })}>
                  <option value="">{t("Scegli…")}</option>
                  {allievi.map((a) => <option key={a.id} value={a.id}>{tr(a.nome)}</option>)}
                </select>
              </div>
            )}
            <div className="azioni">
              <button className="b b-blu" onClick={() => setPromo(nuovaPromo)}
                      disabled={nuovaPromo.tipo === "riservata" ? !nuovaPromo.allievoId : (!nuovaPromo.fino || nuovaPromo.valore == null)}>{t("Attiva la promozione")}</button>
            </div>
          </>
        )}
      </div>

      <div className="stit">
        <span>{t("Lista d'attesa")}{" "}<TagPiano f="listaAttesa" /></span><span>{tr(LISTA_ATTESA.length)}{" "}{t("in coda")}</span>
      </div>
      <div className="blocco" style={{ marginBottom: 40 }}>
        <p className="nota" style={{ marginTop: 0 }}>{t("Quando sei al completo, chi ti cerca non se ne va: si segnala qui e lo richiami tu quando si libera un posto.")}</p>
        {LISTA_ATTESA.map((w) => (
          <div className="recens" key={w.id}>
            <div className="recmeta">
              <span><b>{tr(w.nome)}</b></span><span>{tr(w.ir)}{" "}{t("iR")}</span><span>{t("segnalato il")}{" "}{tr(fmtData(w.quando))}</span>
            </div>
            <p>{tr(w.nota)}</p>
          </div>
        ))}
      </div>
      </>}
      {modoLive && <div style={{ marginBottom: 40 }} />}
    </div>
  );
}

/* ------------------------- 2. PROFILO E PAGINA PUBBLICA ------------------------- */

function CoachProfilo({ coach, profilo, setProfilo }) {
  const [anteprima, setAnteprima] = useState(false);
  const [copiato, setCopiato] = useState(false);
  const link = t("corda.gg/c/{0}", coach.tag);
  const set = (k, v) => setProfilo((prev) => ({ ...prev, [k]: v }));

  if (anteprima)
    return (
      <div className="w">
        <button className="indietro" onClick={() => setAnteprima(false)}>{t("← Torna al profilo")}</button>
        <div className="notaBox" style={{ marginTop: 6 }}>
          <p><b>{t("Così ti vede un pilota.")}</b>{" "}{t("Dati verificati e dichiarazioni restano separati: è la regola su cui è costruita CORDA, e vale anche per te.")}</p>
        </div>

        <div className="acqTesta" style={{ marginTop: 20 }}>
          <Identita numero={profilo.numero} foto={profilo.foto} cat={coach.cat[0]} nome={profilo.nome} taglia="lg" banda={profilo.banda} />
          <div><h2 style={{ fontSize: 26 }}>{tr(profilo.nome)}</h2><div className="nota" style={{ marginTop: 4 }}>{tr(coach.ir)}{" "}{t("iR")}</div></div>
        </div>
        <div className="blocco">
          <div className="riga"><span>{t("Licenza")}</span><span>{tr(coach.lic)} <Fonte tipo="verificato" /></span></div>
          <div className="riga"><span>{t("Anni su iRacing")}</span><span>10 <Fonte tipo="verificato" /></span></div>
          <div className="riga"><span>{t("iRating")}</span><span>{tr(coach.ir)} <Fonte tipo="verificato" /></span></div>
          <div className="riga"><span>{t("Fascia di allievi")}</span><span>{tr(FASCE_FRASE[profilo.fasciaDichiarata])} <Fonte tipo="dichiarato" /></span></div>
          <div className="riga"><span>{t("Vetture")}</span><span style={{ textAlign: "right" }}>{tr(profilo.auto)} <Fonte tipo="dichiarato" /></span></div>
        </div>

        <div className="stit"><span>{t("Risultati degli allievi")}</span><span>{t("variazione iRating mediana")}</span></div>
        <div className="blocco">
          {FASCE.map((f) => {
            const d = coach.fasce[f.k];
            return (
              <div className="riga" key={f.k}>
                <span>{tr(f.l)}</span>
                {d
                  ? <b className="mn" style={{ color: "var(--verde)" }}>+{tr(d[0])}{" "}{t("iR ·")}{" "}{tr(d[1])}{" "}{t("gg ·")}{" "}{tr(d[2])}{" "}{t("allievi")}</b>
                  : <span className="nn">{t("nessun allievo tracciato in questa fascia")}</span>}
              </div>
            );
          })}
          <p className="nota">{t("Dove non c'è storico non c'è un numero: meglio una riga vuota che una media costruita su un allievo solo.")}{" "}<Fonte tipo="verificato" />
          </p>
        </div>

        <div className="stit"><span>{t("Come lavora")}</span></div>
        <div className="blocco" style={{ marginBottom: 40 }}>
          <p style={{ fontSize: 14.5, lineHeight: 1.65 }}>{tr(profilo.bio)}</p>
          <ul className="regole" style={{ marginTop: 14 }}>
            {coach.metodo.map((m) => <li key={m}>{tr(m)}</li>)}
          </ul>
        </div>
      </div>
    );

  return (
    <div className="w">
      <div className="paginaTesta"><h1 className="paginaTitolo">{t("Profilo")}</h1><span className="paginaConta">{t("quello che vede il pilota")}</span></div>
      <div className="blocco" style={{ marginBottom: 14 }}>
        <EditorIdentita numero={profilo.numero} setNumero={(v) => set("numero", v)}
                        foto={profilo.foto} setFoto={(v) => set("foto", v)} cat={coach.cat[0]} nome={profilo.nome}
                        banda={profilo.banda} setBanda={(v) => set("banda", v)} />
      </div>
      <div className="blocco">
        <div className="campo">
          <label htmlFor="pNome">{t("Nome")}</label>
          <input id="pNome" value={profilo.nome} onChange={(e) => set("nome", e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="pBio">{t("Bio")}</label>
          <textarea id="pBio" value={profilo.bio} onChange={(e) => set("bio", e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="pAuto">{t("Vetture e categorie")}</label>
          <input id="pAuto" value={profilo.auto} onChange={(e) => set("auto", e.target.value)} />
        </div>
        <div className="campiAffiancati">
          <div className="campo">
            <label htmlFor="pLingue">{t("Lingue")}</label>
            <input id="pLingue" value={profilo.lingue} onChange={(e) => set("lingue", e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="pFuso">{t("Fuso orario")}</label>
            <select id="pFuso" value={profilo.fuso} onChange={(e) => set("fuso", e.target.value)}>
              {FUSI.map((f) => <option key={f} value={f}>{tr(f)}</option>)}
            </select>
          </div>
        </div>
        <div className="campo">
          <label htmlFor="pFascia">{t("Fascia di allievi a cui ti rivolgi")}</label>
          <select id="pFascia" value={profilo.fasciaDichiarata} onChange={(e) => set("fasciaDichiarata", e.target.value)}>
            {FASCE.map((f) => <option key={f.k} value={f.k}>{tr(f.l)}</option>)}
          </select>
        </div>
        <div className="campo">
          <label>{t("Foto")}</label>
          <div className="lockbox" style={{ padding: 14 }}>
            <span className="ccsm">{t("Caricamento foto")}{" "}<TagAnteprima />{" "}{t("— serve lo storage, non ancora collegato.")}</span>
          </div>
        </div>
        <p className="nota">{t("Quello che scrivi qui è una")}{" "}<b>{t("dichiarazione")}</b>{" "}{t("e viene mostrato come tale. Licenza, anni di account e iRating arrivano invece da iRacing e restano marcati come verificati: non puoi modificarli, ed è esattamente il motivo per cui valgono qualcosa.")}</p>
        <div className="azioni">
          <button className="b b-blu" onClick={() => setAnteprima(true)}>{t("Anteprima pagina pubblica")}</button>
        </div>
      </div>

      <div className="stit"><span>{t("Link pubblico")}</span></div>
      <div className="blocco" style={{ marginBottom: 40 }}>
        <div className="riga">
          <span style={{ minWidth: 0, wordBreak: "break-all" }}>{tr(link)}</span>
          <button className="apri" style={{ flex: "none" }} onClick={() => setCopiato(true)}>{copiato ? t("Copiato") : t("Copia")}</button>
        </div>
        <div className="riga">
          <span>{t("Visite negli ultimi 30 giorni")}{" "}<TagAnteprima /></span>
          <span className="nn">{t("nessun dato: il conteggio non è ancora attivo")}</span>
        </div>
        <p className="nota">{t("Mettilo nel tuo Discord o nella descrizione dei video: chi arriva da lì vede la tua pagina con i dati verificati, non uno screenshot che potrebbe aver fatto chiunque.")}</p>
      </div>
    </div>
  );
}

/* ------------------------------ 8. COMUNICAZIONE ------------------------------ */

function CoachMessaggi({ allievi, allieviAttivi, chatMessaggi, aggiornaMessaggi }) {
  const [aperto, setAperto] = useState("a1");
  const [bozza, setBozza] = useState("");
  const [gruppo, setGruppo] = useState("");
  const [gruppoInviato, setGruppoInviato] = useState(false);
  const [promemoria, setPromemoria] = useState({ h24: true, h1: true });
  const a = allievi.find((x) => x.id === aperto);
  const collegato = a && a.pilotaDemo; // solo il pilota della demo ha un thread vero

  const messaggi = collegato ? (chatMessaggi[COACH_DEMO_ID] || []) : [];

  const invia = () => {
    const t = bozza.trim();
    if (!t || !collegato) return;
    aggiornaMessaggi(COACH_DEMO_ID, (prev) => [
      ...prev,
      { id: `mc-${Date.now()}`, da: "coach", testo: t, quando: new Date().toISOString(), letto: false },
    ]);
    setBozza("");
  };

  return (
    <div className="w">
      <div className="stit" style={{ marginTop: 26 }}><span>{t("Conversazioni")}</span><span>{tr(allieviAttivi.length)}{" "}{t("allievi attivi")}</span></div>
      <div className="filtriNote">
        {allievi.map((x) => (
          <button key={x.id} data-on={aperto === x.id ? "1" : "0"} onClick={() => setAperto(x.id)}>{tr(x.nome)}</button>
        ))}
      </div>

      <div className="blocco" style={{ marginTop: 12 }}>
        {!collegato && (
          <VuotoEsplicito>{t("In questa demo è collegato il thread reale con")}{" "}{tr(ALLIEVI_COACH[0].nome)}{" "}{t("— lo stesso che lui vede dal suo lato. Per gli altri allievi la conversazione è vuota: preferiamo una schermata vuota a una finta.")}</VuotoEsplicito>
        )}
        {collegato && messaggi.map((m) => (
          <div className="msgRiga" key={m.id} data-da={m.da}>
            <div className="msgBolla">{tr(m.testo)}</div>
          </div>
        ))}
        {collegato && (
          <>
            <div className="campo" style={{ marginTop: 14 }}>
              <label htmlFor="msgCoach">{t("Scrivi a")}{" "}{tr(a.nome)}</label>
              <textarea id="msgCoach" value={bozza} onChange={(e) => setBozza(e.target.value)} placeholder={t("Il messaggio arriva davvero nel suo percorso.")} />
            </div>
            <div className="azioni">
              <button className="b b-blu" onClick={invia} disabled={!bozza.trim()}>{t("Invia")}</button>
            </div>
            <p className="nota">{t("Dal suo lato ogni messaggio può essere salvato come nota: la logistica resta qui, non su Discord dove si perde.")}</p>
          </>
        )}
      </div>

      <div className="stit"><span>{t("Promemoria automatici")}{" "}<TagAnteprima /></span></div>
      <div className="blocco">
        <p className="nota" style={{ marginTop: 0 }}>{t("Le impostazioni si salvano, l'invio no: il canale di notifica non è ancora collegato. Quando lo sarà, questi sono gli orari con cui partirà.")}</p>
        {PROMEMORIA_ORE.map((h) => (
          <OpzioneCheck key={h} checked={h === 24 ? promemoria.h24 : promemoria.h1}
                        onChange={() => setPromemoria((p) => (h === 24 ? { ...p, h24: !p.h24 } : { ...p, h1: !p.h1 }))}>
            <span>{t("Avvisa l'allievo")}{" "}{tr(h)} {h === 1 ? t("ora") : t("ore")}{" "}{t("prima della sessione")}</span>
          </OpzioneCheck>
        ))}
      </div>

      <div className="stit"><span>{t("Messaggio a tutti gli allievi attivi")}{" "}<TagAnteprima /></span></div>
      <div className="blocco" style={{ marginBottom: 40 }}>
        <div className="campo">
          <label htmlFor="msgGruppo">{t("Un solo messaggio,")}{" "}{tr(allieviAttivi.length)}{" "}{t("destinatari")}</label>
          <textarea id="msgGruppo" value={gruppo} onChange={(e) => { setGruppo(e.target.value); setGruppoInviato(false); }}
                    placeholder={t("es. Questa settimana sposto le sessioni del martedì al mercoledì.")} />
        </div>
        <div className="azioni">
          <button className="b b-ghost" onClick={() => setGruppoInviato(true)} disabled={!gruppo.trim()}>{t("Invia a tutti")}</button>
        </div>
        {gruppoInviato && (
          <div className="notaBox ambra" style={{ marginTop: 12 }}>
            <p><b>{t("Non è partito niente.")}</b>{" "}{t("L'invio di gruppo non è ancora realizzato: qui vedi come sarà, ma nessuno dei tuoi allievi ha ricevuto questo messaggio.")}</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* --------------------- 9. COMPENSI, FISCO, TRANQUILLITÀ --------------------- */

function CoachCompensi({ compensiAnno, totaleAnno, nettoAnno, maturatoMese, inAttesa, inAttesaMese, nomeAllievo }) {
  const [raggruppa, setRaggruppa] = useState("sessione"); // sessione | allievo | mese
  const [dati, setDati] = useState({ cf: t("BRTMRC88M01F205X"), piva: "", indirizzo: t("Via Roma 12, 20121 Milano") });
  const piano = PIANO_COACH_DEMO;
  const quota = totaleAnno / SOGLIA_FISCALE_EUR;
  const vicino = quota >= AVVISO_SOGLIA_PCT;

  const perAllievo = anyOf({});
  const perMese = anyOf({});
  compensiAnno.forEach((k) => {
    perAllievo[k.allievoId] = (perAllievo[k.allievoId] || 0) + k.lordo;
    const m = k.data.slice(0, 7);
    perMese[m] = (perMese[m] || 0) + k.lordo;
  });

  return (
    <div className="w">
      <div className="stit" style={{ marginTop: 26 }}><span>{t("Compensi")}{" "}{tr(ANNO_DEMO)}</span><span>{tr(compensiAnno.length)}{" "}{t("sessioni")}</span></div>
      <div className="kpigrid">
        <div className="kbox">
          <div className="klab">{t("Totale lordo")}</div>
          <div className="kval">{tr(eur(totaleAnno))}</div>
          <div className="ccsm" style={{ marginTop: 6 }}>{t("netto")}{" "}{tr(eur(nettoAnno))}{" "}{t("· commissione")}{" "}{tr(Math.round(COMMISSIONI_PIANO[piano] * 100))}%</div>
        </div>
        <div className="kbox">
          <div className="klab">{t("In attesa di liquidazione")}</div>
          <div className="kval">{tr(eur(inAttesa))}</div>
          <div className="ccsm" style={{ marginTop: 6 }}>{t("di cui")}{" "}{tr(eur(inAttesaMese))}{" "}{t("del mese in corso ·")}{" "}{tr(eur(maturatoMese))}{" "}{t("maturati in tutto ad agosto")}</div>
        </div>
      </div>

      <div className="stit"><span>{t("Contatore soglia fiscale")}</span><span>{t("promemoria, non consulenza")}</span></div>
      <div className={`blocco ${vicino ? "" : ""}`}>
        <div className="orebar" style={{ marginTop: 0 }}>
          <i className="orebarfill" style={{ width: `${Math.min(100, quota * 100)}%`, background: vicino ? "var(--ambra)" : "var(--verde)" }} />
        </div>
        <div className="riga" style={{ marginTop: 10 }}>
          <span>{t("Compensi")}{" "}{tr(ANNO_DEMO)}</span>
          <b className="mn">{tr(eur(totaleAnno))}{" "}{t("su")}{" "}{tr(eur(SOGLIA_FISCALE_EUR))}</b>
        </div>
        <div className="notaBox ambra" style={{ marginTop: 12 }}>
          <p>
            <b>{t("Avvertenza.")}</b>{" "}{t("Questo contatore è un promemoria informativo, non consulenza fiscale. La soglia di")}{" "}{tr(eur(SOGLIA_FISCALE_EUR))}{" "}{t("è impostata come variabile di configurazione e")}<b>{" "}{t("va confermata con un commercialista")}</b>{t(": la tua situazione può essere diversa (altri redditi, regime già aperto, contributi). CORDA non ti dice cosa fare, ti dice solo a che punto sei.")}</p>
        </div>
      </div>

      <div className="stit"><span>{t("Estratto")}</span></div>
      <div className="filtriNote">
        {[["sessione", t("Per sessione")], ["allievo", t("Per allievo")], ["mese", t("Per mese")]].map(([k, l]) => (
          <button key={k} data-on={raggruppa === k ? "1" : "0"} onClick={() => setRaggruppa(k)}>{tr(l)}</button>
        ))}
      </div>

      {raggruppa === "sessione" && (
        <div className="tab tab4" style={{ marginTop: 12 }}>
          <div className="tabTesta"><span>{t("Data")}</span><span>{t("Allievo")}</span><span>{t("Lordo / netto")}</span><span>{t("Stato")}</span></div>
          {compensiAnno.slice().reverse().map((k) => (
            <div className="tabRiga" key={k.id}>
              <span><i className="et">{t("Data")}</i>{tr(fmtData(k.data))}</span>
              <span><i className="et">{t("Allievo")}</i>{tr(nomeAllievo(k.allievoId))}</span>
              <span><i className="et">{t("Lordo / netto")}</i>{tr(eur(k.lordo))} <span className="nn">/ {tr(eur(nettoCoach(k.lordo, piano)))}</span></span>
              <span><i className="et">{t("Stato")}</i><span className={`statoPag ${k.stato}`}>{tr(STATO_COMPENSO[k.stato])}</span></span>
            </div>
          ))}
        </div>
      )}

      {raggruppa === "allievo" && (
        <div className="tab tab3" style={{ marginTop: 12 }}>
          <div className="tabTesta"><span>{t("Allievo")}</span><span>{t("Sessioni")}</span><span>{t("Lordo")}</span></div>
          {Object.keys(perAllievo).map((id) => (
            <div className="tabRiga" key={id}>
              <span><i className="et">{t("Allievo")}</i>{tr(nomeAllievo(id))}</span>
              <span><i className="et">{t("Sessioni")}</i>{tr(compensiAnno.filter((k) => k.allievoId === id).length)}</span>
              <span><i className="et">{t("Lordo")}</i>{tr(eur(perAllievo[id]))}</span>
            </div>
          ))}
        </div>
      )}

      {raggruppa === "mese" && (
        <div className="tab tab3" style={{ marginTop: 12 }}>
          <div className="tabTesta"><span>{t("Mese")}</span><span>{t("Sessioni")}</span><span>{t("Lordo")}</span></div>
          {Object.keys(perMese).sort().reverse().map((m) => (
            <div className="tabRiga" key={m}>
              <span><i className="et">{t("Mese")}</i>{tr(m)}</span>
              <span><i className="et">{t("Sessioni")}</i>{tr(compensiAnno.filter((k) => k.data.slice(0, 7) === m).length)}</span>
              <span><i className="et">{t("Lordo")}</i>{tr(eur(perMese[m]))}</span>
            </div>
          ))}
        </div>
      )}

      <div className="stit"><span>{t("Documenti")}</span></div>
      <div className="blocco">
        <div className="riga">
          <span>{t("Ricevute e fatture generate dalla piattaforma")}{" "}<TagAnteprima /></span>
          <span className="nn">{t("non ancora attivo")}</span>
        </div>
        <div className="riga">
          <span>{t("Export annuale per il commercialista (CSV/PDF)")}{" "}<TagAnteprima /> <TagPiano f="export" /></span>
          <span className="nn">{t("non ancora attivo")}</span>
        </div>
        <p className="nota">{t("Generare documenti fiscali validi non è una schermata: è una responsabilità. Finché non è fatta bene, qui non trovi un bottone che finge di funzionare.")}</p>
      </div>

      <div className="stit"><span>{t("I tuoi dati fiscali")}</span></div>
      <div className="blocco" style={{ marginBottom: 40 }}>
        <p className="nota" style={{ marginTop: 0 }}>{t("Servono alla piattaforma per gli obblighi di comunicazione: senza questi, i compensi non possono essere liquidati.")}</p>
        <div className="campo">
          <label htmlFor="fCf">{t("Codice fiscale")}</label>
          <input id="fCf" value={dati.cf} onChange={(e) => setDati({ ...dati, cf: e.target.value })} />
        </div>
        <div className="campo">
          <label htmlFor="fPiva">{t("Partita IVA (se la hai)")}</label>
          <input id="fPiva" value={dati.piva} onChange={(e) => setDati({ ...dati, piva: e.target.value })} placeholder={t("Nessuna: compenso occasionale")} />
        </div>
        <div className="campo">
          <label htmlFor="fInd">{t("Dati di fatturazione")}</label>
          <input id="fInd" value={dati.indirizzo} onChange={(e) => setDati({ ...dati, indirizzo: e.target.value })} />
        </div>
      </div>
    </div>
  );
}

/* --------------------------- 10. ANALISI E RISULTATI --------------------------- */

function CoachRisultati({ coach, allievi, allieviAttivi, aRischio, compensiAnno, nomeAllievo, apriAllievo }) {
  const sessioni = compensiAnno.length;
  const conRitorno = allievi.filter((a) => a.sessioni > 1).length;
  const tassoRitorno = Math.round((conRitorno / allievi.length) * 100);

  return (
    <div className="w">
      <div className="stit" style={{ marginTop: 26 }}><span>{t("Il tuo riepilogo")}</span><span>{tr(ANNO_DEMO)}</span></div>
      <div className="kpigrid">
        <div className="kbox">
          <div className="klab">{t("Sessioni svolte")}</div>
          <div className="kval">{tr(sessioni)}</div>
          <div className="ccsm" style={{ marginTop: 6 }}>{t("calcolate dalle sessioni pagate")}</div>
        </div>
        <div className="kbox">
          <div className="klab">{t("Allievi seguiti")}</div>
          <div className="kval">{tr(allievi.length)}</div>
          <div className="ccsm" style={{ marginTop: 6 }}>{tr(allieviAttivi.length)}{" "}{t("attivi ora")}</div>
        </div>
        <div className="kbox">
          <div className="klab">{t("Tasso di ritorno")}</div>
          <div className="kval">{tr(tassoRitorno)}%</div>
          <div className="ccsm" style={{ marginTop: 6 }}>{t("allievi tornati dopo la prima sessione")}</div>
        </div>
        <div className="kbox">
          <div className="klab">{t("No-show")}</div>
          <div className="kval">0</div>
          <div className="ccsm" style={{ marginTop: 6 }}>{t("nessuna contestazione aperta")}</div>
        </div>
      </div>

      <div className="stit"><span>{t("Dove sei forte")}</span><span>{t("variazione iRating mediana")}{" "}<TagAnteprima /></span></div>
      <div className="blocco">
        {FASCE.map((f) => {
          const d = coach.fasce[f.k];
          return (
            <div className="riga" key={f.k}>
              <span>{tr(f.l)}</span>
              {d
                ? <b className="mn" style={{ color: "var(--verde)" }}>+{tr(d[0])}{" "}{t("iR ·")}{" "}{tr(d[1])}{" "}{t("gg ·")}{" "}{tr(d[2])}{" "}{t("allievi")}</b>
                : <span className="nn">{t("nessun allievo tracciato")}</span>}
            </div>
          );
        })}
        <p className="nota">{t("Questi numeri dipendono dall'integrazione iRacing, che non c'è ancora: nella demo sono dati di esempio. Quando l'integrazione ci sarà, saranno l'unica cosa che un pilota guarda davvero prima di scegliere.")}</p>
      </div>

      <div className="stit"><span>{t("Confronto fra i tuoi allievi")}{" "}<TagAnteprima /> <TagPiano f="confronto" /></span></div>
      <div className="tab tab4">
        <div className="tabTesta"><span>{t("Allievo")}</span><span>{t("iRating")}</span><span>{t("Sessioni")}</span><span>{t("Andamento")}</span></div>
        {allievi.map((a) => (
          <button className="tabRiga cliccabile" key={a.id} onClick={() => apriAllievo(a.id)}>
            <span><i className="et">{t("Allievo")}</i><b>{tr(a.nome)}</b></span>
            <span><i className="et">{t("iRating")}</i>{tr(a.ir)}{" "}{t("iR")}</span>
            <span><i className="et">{t("Sessioni")}</i>{tr(a.sessioni)}</span>
            <span><i className="et">{t("Andamento")}</i><Spark curva={a.curva} start={a.curvaStart} w={90} h={26} /></span>
          </button>
        ))}
      </div>

      <div className="stit"><span>{t("A rischio abbandono")}{" "}<TagPiano f="abbandono" /></span></div>
      <div className="blocco">
        {aRischio.length === 0 && <VuotoEsplicito>{t("Nessun allievo fermo da più di")}{" "}{tr(SETTIMANE_RISCHIO_ABBANDONO)}{" "}{t("settimane.")}</VuotoEsplicito>}
        {aRischio.map((a) => (
          <div className="riga" key={a.id}>
            <span>{tr(a.nome)} <span className="nn">{t("· ultima sessione")}{" "}{tr(fmtData(a.ultimaSessione))}</span></span>
            <button className="apri" style={{ flex: "none" }} onClick={() => apriAllievo(a.id)}>{t("fermo da")}{" "}{tr(settimaneDa(a.ultimaSessione))}{" "}{t("settimane →")}</button>
          </div>
        ))}
      </div>

      {/* 12. telemetria: abbozzo visivo, non implementata */}
      <div className="stit"><span>{t("Telemetria")}{" "}<TagAnteprima /> <TagPiano f="telemetria" /></span></div>
      <div className="blocco" style={{ marginBottom: 40 }}>
        <p style={{ fontSize: 14.5, lineHeight: 1.6 }}>{t("L'analisi telemetrica esiste già altrove e la sanno fare in tanti. Quello che non esiste è vederla")}{" "}<b>{t("insieme al percorso di coaching")}</b>{t(": «da quando lavoriamo sulla frenata, il degrado nel terzo stint è calato».")}</p>
        <div className="telemetria">
          {[[t("Consumo gomme"), t("−18% degrado nel 3° stint")], [t("Carburante"), t("1.9 l/giro")],
            [t("Passo gara"), t("1:47.8 medio · Δ 0.3")], [t("Confronto sessioni"), t("4 sessioni sovrapposte")],
            [t("Temperatura aria"), "24 °C"], [t("Temperatura asfalto"), "31 °C"]].map(([t, v]) => (
            <div className="telBox" key={t}>
              <div className="klab">{t}</div>
              <div className="mn" style={{ marginTop: 6, fontSize: 15 }}>{tr(v)}</div>
            </div>
          ))}
        </div>
        <div className="notaBox ambra" style={{ marginTop: 14 }}>
          <p>
            <b>{t("Vista statica, non implementata.")}</b>{" "}{t("Serve la telemetria via SDK iRacing, che oggi non abbiamo. I numeri qui sopra sono un esempio di come sarà la pagina, non misure reali: non usarli con un allievo.")}</p>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------- 11. PIANI E ABBONAMENTO ---------------------------- */

function CoachPiani() {
  return (
    <div className="w">
      <div className="stit" style={{ marginTop: 26 }}><span>{t("Scegli il piano")}</span><span>{t("prezzi indicativi")}</span></div>
      <div className="notaBox ambra">
        <p>
          <b>{t("Niente di tutto questo è attivo.")}</b>{" "}{t("I prezzi sono indicativi e servono a raccogliere la tua reazione, non a venderti qualcosa: in questa demo non esiste alcun pagamento, e tutte le funzioni dei piani superiori sono sbloccate perché tu possa provarle e dirci se valgono la cifra.")}</p>
      </div>

      <div className="pianiGrid">
        {PIANI.map((p) => (
          <div className="pianoCard" key={p.id} data-corrente={p.id === PIANO_COACH_DEMO ? "1" : "0"}>
            <div className="rigaTop">
              <div>
                <div className="ccnome">{tr(p.nome)}</div>
                <div className="ccsm">{t(p.riga, LIMITE_ALLIEVI_FREE)}</div>
              </div>
              {p.id === PIANO_COACH_DEMO && <span className="irTag ok">{t("Il tuo")}</span>}
            </div>
            <div className="prezzo lg" style={{ marginTop: 12 }}>
              {p.prezzo === 0 ? "0 €" : `${p.prezzo} €`}<small>{" "}{t("/ mese")}</small>
            </div>
            <div className="ccsm">{t("commissione")}{" "}{tr(Math.round(COMMISSIONI_PIANO[p.id] * 100))}{t("% sulle ore vendute")}</div>
            <ul className="regole" style={{ marginTop: 14 }}>
              {p.funzioni.map((f) => <li key={f}>{tr(f)}</li>)}
            </ul>
            {p.id !== "free" && <p className="nota">{t("Comprende tutto il piano precedente.")}</p>}
          </div>
        ))}
      </div>

      <p className="nota" style={{ marginBottom: 40 }}>{t("Nel resto dell'area coach le funzioni dei piani superiori sono segnate con un'etichetta discreta (")}<TagPiano f="preparazione" /> <TagPiano f="telemetria" />{t("). Non bloccano niente: se le proviamo insieme e non le usi, non devi pagarle.")}</p>
    </div>
  );
}

/* ------------------------------ CANDIDATURA COACH ------------------------------ */

const FASCE_ORARIE = ["Feriali mattina", "Feriali pomeriggio", "Feriali sera", "Weekend giorno", "Weekend sera"];

function Candidatura({ chiudi, vaiLoginCoach, registraCoach = anyOf(null) }) {
  // in accesso anticipato si va dritti all'account: nome, email, password
  const leggera = modoLive && ACCESSO_ANTICIPATO;
  const [step, setStep] = useState(leggera ? 25 : 1); // 1 requisiti · 2 questionario · 25 account (live) · 3 conferma

  // live: account e dati fiscali, che servono per pagare i compensi
  const [acc, setAcc] = useState({ nome: "", email: "", password: "", nome_fiscale: "", codice_fiscale: "", partita_iva: "",
    via: "", citta: "", cap: "", provincia: "", paese: "IT" });
  const [erroreAcc, setErroreAcc] = useState(anyOf(null));
  const [invioAcc, setInvioAcc] = useState(false);
  const [accettoAcc, setAccettoAcc] = useState(false);
  const [naz, setNaz] = useState("");
  const [irC, setIrC] = useState("");
  const [lingueC, setLingueC] = useState([""].slice(0, 0));
  const setA = (k) => (e) => setAcc((prev) => ({ ...prev, [k]: e.target.value }));
  const inviaAccount = async () => {
    setErroreAcc(null);
    const irN = Number(irC);
    if (!irC || !(irN >= 1 && irN <= 15000)) { setErroreAcc({ cosa: t("Indica il tuo iRating attuale."), azione: t("Scrivi il numero che vedi su iRacing (fino a 15.000): i piloti scelgono il coach anche in base a questo. Potrai aggiornarlo dal profilo.") }); return; }
    if (!naz || lingueC.length === 0) { setErroreAcc({ cosa: t("Indica la tua nazionalità e almeno una lingua in cui fai coaching."), azione: t("I piloti scelgono il coach anche in base alla lingua: scegli la nazionalità e tocca le lingue che parli durante le sessioni.") }); return; }
    if (!accettoAcc) { setErroreAcc({ cosa: t("Per inviare la candidatura devi accettare i Termini di servizio."), azione: t("Spunta la casella qui sopra.") }); return; }
    setInvioAcc(true);
    try {
      await registraCoach({
        nome: acc.nome, email: acc.email, password: acc.password, nazionalita: naz, lingue: lingueC, irating: irN,
        ...(leggera ? {} : { fiscale: {
          nome_fiscale: acc.nome_fiscale || acc.nome, codice_fiscale: acc.codice_fiscale,
          ...(acc.partita_iva.trim() ? { partita_iva: acc.partita_iva.trim() } : {}),
          indirizzo: { via: acc.via, citta: acc.citta, cap: acc.cap, ...(acc.provincia.trim() ? { provincia: acc.provincia } : {}) },
          paese: acc.paese,
        } }),
      });
      setStep(3);
    } catch (e) { setErroreAcc(e); }
    finally { setInvioAcc(false); }
  };

  // cancello 1: requisiti automatici, verificati (in produzione) via account iRacing
  const [licenza, setLicenza] = useState("");
  const [anni, setAnni] = useState("");
  const [irMin, setIrMin] = useState("");
  const rispostoRequisiti = licenza !== "" && anni !== "" && irMin !== "";
  const requisitiOk = licenza === "A" && anni === "si" && irMin === "si";

  // cancello 2: questionario, 12 domande, revisione manuale
  const [r, setR] = useState({
    categoria: "", fascia: "", ore: "", fasceOrarie: FASCE_ORARIE.slice(0, 0), software: "",
    conduzione: "", postazione: "", q8: "", q9: "", q10: "", q11: "", q12: "",
  });
  const set = (k) => (e) => setR((prev) => ({ ...prev, [k]: e.target.value }));
  const toggleOraria = (v) =>
    setR((prev) => ({
      ...prev,
      fasceOrarie: prev.fasceOrarie.includes(v)
        ? prev.fasceOrarie.filter((x) => x !== v)
        : [...prev.fasceOrarie, v],
    }));

  const questionarioCompleto =
    r.categoria && r.fascia && r.ore && r.fasceOrarie.length > 0 && r.software &&
    r.conduzione && r.postazione && r.q8 && r.q9 && r.q10 && r.q11 && r.q12;

  if (step === 3)
    return (
      <div className="w colonna">
        <button className="indietro" onClick={chiudi}>{t("← Torna alla home")}</button>
        {!leggera && <Settori attivo={3} etichette={[t("Requisiti"), t("Questionario"), t("Prova")]} />}
        {leggera ? (
          <div className="ok" style={{ marginBottom: 40 }}>
            <h2 style={{ fontSize: 24, color: "var(--verde)" }}>{t("Profilo creato")}</h2>
            <p style={{ marginTop: 10, fontSize: 14.5, lineHeight: 1.6 }}>{t("Benvenuto tra i primi coach di CORDA Racing Academy. Ora prepara presentazione, agenda e offerte: al lancio sarai tra i primi profili che i piloti vedono, e ti avvisiamo noi via email.")}</p>
            <button className="b b-rosso" style={{ marginTop: 14 }} onClick={vaiLoginCoach}>{t("Vai all'area coach")}</button>
          </div>
        ) : <>
        <div className="ok">
          <h2 style={{ fontSize: 24, color: "var(--verde)" }}>{t("Candidatura inviata")}</h2>
          <p style={{ marginTop: 10, fontSize: 14.5, lineHeight: 1.6 }}>{t("Requisiti verificati, questionario ricevuto. Le risposte aperte le leggiamo a mano: se il profilo torna, ti scriviamo per fissare la prova.")}</p>
        </div>
        <div className="stit"><span>{t("Stato candidatura")}</span></div>
        <div className="blocco" style={{ marginBottom: 40 }}>
          <div className="riga"><span>{t("Requisiti automatici")}</span><b className="mn" style={{ color: "var(--verde)" }}>{t("superati")}</b></div>
          <div className="riga"><span>{t("Questionario")}</span><b className="mn" style={{ color: "var(--verde)" }}>{t("in revisione")}</b></div>
          <div className="riga"><span>{t("Prova reale · 30 minuti")}</span><span className="nn">{t("in attesa di approvazione del questionario")}</span></div>
          <p className="nota">{t("Appena il questionario è approvato lo stato passa a \"in attesa di prova\": una sessione da 30 minuti in cui fai coaching a un pilota vero, non a noi.")}</p>
          {modoLive && <p className="nota">{t("Il tuo account è già attivo: puoi entrare nell'area coach per preparare agenda, offerte e verifica dei pagamenti. Il profilo diventa visibile ai piloti quando la candidatura è approvata.")}</p>}
          {modoLive && <button className="b b-rosso" style={{ marginTop: 10 }} onClick={vaiLoginCoach}>{t("Vai all'area coach")}</button>}
        </div>
        </>}
      </div>
    );

  if (step === 25) {
    const campo = (k, etichetta, tipo = "text", auto = "") => (
      <div className="campo">
        <label htmlFor={`ca-${k}`}>{etichetta}</label>
        <input id={`ca-${k}`} type={tipo} autoComplete={auto || undefined} value={acc[k]} onChange={setA(k)} />
      </div>
    );
    return (
      <div className="w colonna">
        {leggera
          ? <button className="indietro" onClick={chiudi}>{t("← Torna alla home")}</button>
          : <button className="indietro" onClick={() => setStep(2)}>{t("← Torna al questionario")}</button>}
        {!leggera && <Settori attivo={3} etichette={[t("Requisiti"), t("Questionario"), t("Account")]} />}
        <h2 className="h2" style={{ marginBottom: 6 }}>{t("Il tuo account coach")}</h2>
        <p className="p" style={{ marginTop: 0 }}>{leggera
          ? t("Crea gratis il tuo profilo da coach: bastano nome, email e password. I dati fiscali e la verifica dei pagamenti si chiedono solo al lancio, prima di ricevere compensi.")
          : t("I dati fiscali servono per pagarti i compensi e per le ricevute. Restano sul server di CORDA e non compaiono sul tuo profilo pubblico.")}</p>
        {campo("nome", t("Nome e cognome"), "text", "name")}
        {campo("email", t("Email"), "email", "email")}
        {campo("password", t("Password (almeno 10 caratteri)"), "password", "new-password")}
        <div className="campo">
          <label htmlFor="ca-ir">{t("Il tuo iRating attuale")}</label>
          <input id="ca-ir" className="mn" inputMode="numeric" maxLength={5} placeholder="3500" value={irC}
                 onChange={(e) => setIrC(e.target.value.replace(/[^0-9]/g, "").slice(0, 5))} />
          <p className="nota" style={{ marginTop: 6 }}>{t("Lo vedono i piloti sul tuo profilo e ordina l'elenco dei coach. Lo aggiorni tu dal profilo quando cambia.")}</p>
        </div>
        <div className="campo">
          <label htmlFor="ca-naz">{t("Nazionalità")}</label>
          <ScegliPaese id="ca-naz" value={naz} onChange={setNaz} />
        </div>
        <div className="campo">
          <label htmlFor="ca-lingue">{t("Lingue in cui fai coaching")}{" "}<span className="nn">({t("una o più")})</span></label>
          <ScegliLingue id="ca-lingue" value={lingueC} onChange={setLingueC} />
          <p className="nota" style={{ marginTop: 6 }}>{t("Le vedono i piloti sul tuo profilo e possono cercare i coach per lingua.")}</p>
        </div>
        {!leggera && <>
        <div className="stit"><span>{t("Dati fiscali")}</span></div>
        {campo("nome_fiscale", t("Intestatario (se diverso dal nome)"))}
        {campo("codice_fiscale", t("Codice fiscale"))}
        {campo("partita_iva", t("Partita IVA (facoltativa)"))}
        {campo("via", t("Indirizzo"), "text", "street-address")}
        {campo("citta", t("Città"), "text", "address-level2")}
        {campo("cap", t("CAP"), "text", "postal-code")}
        {campo("provincia", t("Provincia"), "text", "address-level1")}
        <div className="campo">
          <label htmlFor="ca-paese">{t("Paese")}</label>
          <select id="ca-paese" value={acc.paese} onChange={setA("paese")}>
            {["IT", "SM", "CH", "FR", "DE", "ES", "AT", "GB", "NL", "BE", "PT", "US"].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        </>}
        <AccettaTermini ok={accettoAcc} setOk={setAccettoAcc} />
        {erroreAcc && <ErroreBox e={erroreAcc} onChiudi={() => setErroreAcc(null)} />}
        <div style={{ margin: "16px 0 40px" }}>
          <button className="b b-rosso b-lg" style={{ width: "100%" }} disabled={invioAcc} onClick={inviaAccount}>
            {invioAcc ? t("Attendi…") : leggera ? t("Crea il profilo") : t("Invia candidatura")}
          </button>
        </div>
      </div>
    );
  }

  if (step === 2)
    return (
      <div className="w colonna">
        <button className="indietro" onClick={() => setStep(1)}>{t("← Torna ai requisiti")}</button>
        <Settori attivo={2} etichette={[t("Requisiti"), t("Questionario"), t("Prova")]} />
        <h2 className="h2" style={{ marginBottom: 6 }}>{t("Questionario")}</h2>
        <p className="p" style={{ marginTop: 0 }}>{t("12 domande. Le prime sono operative, le ultime aperte: al lancio le leggiamo di persona, non c'è un punteggio automatico.")}</p>

        <div className="campo">
          <label>{t("1 · Categoria in cui vuoi fare coaching")}</label>
          <select value={r.categoria} onChange={set("categoria")}>
            <option value="">{t("Seleziona…")}</option>
            <option value="coperte">{t("Ruote coperte")}</option>
            <option value="scoperte">{t("Ruote scoperte")}</option>
            <option value="entrambe">{t("Entrambe")}</option>
          </select>
        </div>
        <div className="campo">
          <label>{t("2 · Fascia di iRating a cui ti rivolgi")}</label>
          <select value={r.fascia} onChange={set("fascia")}>
            <option value="">{t("Seleziona…")}</option>
            <option value="b1">{t("Sotto 1.5k")}</option>
            <option value="b2">1.5k – 2.5k</option>
            <option value="b3">2.5k – 4k</option>
            <option value="b4">{t("Sopra 4k")}</option>
            <option value="piu">{t("Più di una")}</option>
          </select>
        </div>
        <div className="campo">
          <label>{t("3 · Ore a settimana che puoi dedicare")}</label>
          <select value={r.ore} onChange={set("ore")}>
            <option value="">{t("Seleziona…")}</option>
            <option value="sotto3">{t("Sotto 3")}</option>
            <option value="3-6">3 – 6</option>
            <option value="6-12">6 – 12</option>
            <option value="oltre12">{t("Oltre 12")}</option>
          </select>
        </div>
        <div className="campo">
          <label>{t("4 · Fasce orarie in cui sei disponibile")}</label>
          <div className="checkgrid">
            {FASCE_ORARIE.map((v) => (
              <OpzioneCheck key={v} checked={r.fasceOrarie.includes(v)} onChange={() => toggleOraria(v)}>
                {tr(v)}
              </OpzioneCheck>
            ))}
          </div>
        </div>
        <div className="campo">
          <label>{t("5 · Software che usi per la telemetria")}</label>
          <select value={r.software} onChange={set("software")}>
            <option value="">{t("Seleziona…")}</option>
            <option value="motec">{t("MoTeC")}</option>
            <option value="atlas">{t("Atlas")}</option>
            <option value="ispeed">{t("iSpeed")}</option>
            <option value="altro">{t("Altro")}</option>
            <option value="nessuno">{t("Nessuno")}</option>
          </select>
        </div>
        <div className="campo">
          <label>{t("6 · Come conduci una sessione")}</label>
          <select value={r.conduzione} onChange={set("conduzione")}>
            <option value="">{t("Seleziona…")}</option>
            <option value="live">{t("Voce live in gara")}</option>
            <option value="telemetria">{t("Analisi telemetria registrata")}</option>
            <option value="entrambi">{t("Entrambi")}</option>
          </select>
        </div>
        <div className="campo">
          <label>{t("7 · Hai una postazione da cui condividere schermo e telemetria in tempo reale?")}</label>
          <select value={r.postazione} onChange={set("postazione")}>
            <option value="">{t("Seleziona…")}</option>
            <option value="si">{t("Sì")}</option>
            <option value="no">{t("No")}</option>
          </select>
        </div>

        <div className="campo">
          <label>{t("8 · Descrivi come struttureresti la prima sessione con un pilota che non conosci.")}</label>
          <textarea value={r.q8} onChange={set("q8")} />
        </div>
        <div className="campo">
          <label>{t("9 · Un allievo dopo tre sessioni non è migliorato. Cosa fai?")}</label>
          <textarea value={r.q9} onChange={set("q9")} />
        </div>
        <div className="campo">
          <label>{t("10 · Un allievo vuole lavorare sulla velocità in curva, ma dai suoi dati vedi che perde soprattutto in staccata. Come gestisci la differenza tra quello che chiede e quello che gli serve?")}</label>
          <textarea value={r.q10} onChange={set("q10")} />
        </div>
        <div className="campo">
          <label>{t("11 · Raccontaci un tuo limite come pilota e come l'hai affrontato.")}</label>
          <textarea value={r.q11} onChange={set("q11")} />
        </div>
        <div className="campo">
          <label>{t("12 · Perché vuoi fare coaching su una piattaforma piccola e nuova invece che sul tuo Discord?")}</label>
          <textarea value={r.q12} onChange={set("q12")} />
        </div>

        <div style={{ margin: "16px 0 40px" }}>
          <button className="b b-rosso b-lg" style={{ width: "100%" }} disabled={!questionarioCompleto}
                  onClick={() => setStep(modoLive ? 25 : 3)}>
            {questionarioCompleto ? (modoLive ? t("Continua: crea il tuo account") : t("Invia candidatura")) : t("Rispondi a tutte le domande per continuare")}
          </button>
        </div>
      </div>
    );

  return (
    <div className="w colonna">
      <button className="indietro" onClick={chiudi}>{t("← Torna alla home")}</button>
      <Settori attivo={1} etichette={[t("Requisiti"), t("Questionario"), t("Prova")]} />
      <h2 className="h2" style={{ marginBottom: 6 }}>{t("Candidati come coach")}</h2>
      <p className="p" style={{ marginTop: 0 }}>{t("Tre condizioni verificate tramite il tuo account iRacing. Da sole determinano se puoi candidarti: non bloccano una singola prenotazione, quello lo fa la forbice di livello con ogni pilota.")}</p>

      <div className="filtri">
        <div className="fhead"><span>{t("Requisiti")}</span><span>{t("Verificati su iRacing")}</span></div>
        <div className="frow">
          <label htmlFor="rl">{t("Licenza")}</label>
          <select id="rl" value={licenza} onChange={(e) => setLicenza(e.target.value)}>
            <option value="">{t("Seleziona…")}</option>
            <option value="A">{t("Licenza A")}</option>
            <option value="altra">{t("Licenza B, C o D")}</option>
          </select>
        </div>
        <div className="frow">
          <label htmlFor="ra">{t("Account ≥ 3 anni")}</label>
          <select id="ra" value={anni} onChange={(e) => setAnni(e.target.value)}>
            <option value="">{t("Seleziona…")}</option>
            <option value="si">{t("Sì, da almeno 3 anni")}</option>
            <option value="no">{t("No, meno di 3 anni")}</option>
          </select>
        </div>
        <div className="frow">
          <label htmlFor="ri">{t("iRating ≥ 3.000")}</label>
          <select id="ri" value={irMin} onChange={(e) => setIrMin(e.target.value)}>
            <option value="">{t("Seleziona…")}</option>
            <option value="si">{t("Sì, 3.000 o più")}</option>
            <option value="no">{t("No, sotto i 3.000")}</option>
          </select>
        </div>
      </div>

      {rispostoRequisiti && !requisitiOk && (
        <div className="notaBox rossa">
          <p>
            <b>{t("Non soddisfi ancora i requisiti minimi.")}</b>{" "}{t("Servono licenza A, almeno 3 anni di account iRacing e un iRating minimo di 3.000 per candidarsi come coach su CORDA. Puoi ricandidarti appena li raggiungi.")}</p>
        </div>
      )}

      {requisitiOk && (
        <div style={{ margin: "20px 0 40px" }}>
          <button className="b b-rosso b-lg" style={{ width: "100%" }} onClick={() => setStep(2)}>{t("Continua al questionario")}</button>
        </div>
      )}

      <p className="nota">{t("Hai già un profilo attivo?")}{" "}<button className="apri" style={{ display: "inline", padding: 0 }}
          onClick={vaiLoginCoach}>{t("Accedi")}</button>
      </p>
    </div>
  );
}

/* ---------------------------------- APP ---------------------------------- */

export default function App() {
  const [pagina, setPagina] = useState(location.hash === "#coach" ? "coach" : "home"); // home | coach | login | app | candidatura | legale
  const [loginNuovo, setLoginNuovo] = useState(false);
  // la vetrina ha un indirizzo suo (#coach), da condividere; il tasto indietro ci torna
  useEffect(() => {
    const suHash = () => setPagina((p) => (location.hash === "#coach" ? "coach" : p === "coach" ? "home" : p));
    window.addEventListener("hashchange", suHash);
    window.addEventListener("popstate", suHash);
    return () => { window.removeEventListener("hashchange", suHash); window.removeEventListener("popstate", suHash); };
  }, []);
  useEffect(() => {
    if (pagina !== "coach" && location.hash === "#coach") history.replaceState(null, "", location.pathname + location.search);
  }, [pagina]);
  // pagine legali: raggiungibili anche da indirizzo diretto (#termini, #privacy…)
  const docDaHash = () => (DOCUMENTI as string[]).includes(location.hash.slice(1)) ? (location.hash.slice(1) as ChiaveDoc) : null;
  const [docLegale, setDocLegale] = useState<ChiaveDoc | null>(docDaHash);
  useEffect(() => {
    const suHash = () => setDocLegale(docDaHash());
    window.addEventListener("hashchange", suHash);
    return () => window.removeEventListener("hashchange", suHash);
  }, []);
  const apriLegale = (k: ChiaveDoc) => {
    if (location.hash !== `#${k}`) history.pushState(null, "", `#${k}`);
    setDocLegale(k); window.scrollTo(0, 0);
  };
  const chiudiLegale = () => {
    history.pushState(null, "", location.pathname + location.search);
    setDocLegale(null); window.scrollTo(0, 0);
  };
  const [ruolo, setRuolo] = useState("pilota");
  const [tab, setTab] = useState("home");
  const [identitaPilota, setIdentitaPilota] = useState({ numero: PILOTA_DEMO.numero, foto: anyOf(PILOTA_DEMO.foto), banda: "" });
  // live: numero e banda si salvano sul server (mezzo secondo dopo l'ultima
  // modifica); il primo aggiornamento, quello del caricamento, non si rimanda
  const targaSalvata = useRef(""); // "" = non ancora caricata dal server
  useEffect(() => {
    if (!modoLive || !targaSalvata.current) return;
    const chiaveTarga = `${identitaPilota.numero}|${identitaPilota.banda}`;
    if (chiaveTarga === targaSalvata.current) return;
    const tm = setTimeout(() => {
      targaSalvata.current = chiaveTarga;
      api("PUT", "/api/pilota/targa", { corpo: { numero: identitaPilota.numero || null, banda: identitaPilota.banda || null } }).catch(setErroreLive);
    }, 600);
    return () => clearTimeout(tm);
  }, [identitaPilota.numero, identitaPilota.banda]);
  const [tabCoach, setTabCoach] = useState("oggi");
  const [guidaAperta, setGuidaAperta] = useState(false);
  useEffect(() => { setGuidaAperta(false); }, [tab, tabCoach, ruolo, pagina]);
  // lingua del sito: i testi passano da t()/tr(), che leggono la lingua
  // corrente; cambiare questo stato fa ridisegnare tutto nella nuova lingua
  const [lingua, setLingua] = useState(linguaCorrente());
  const cambiaLingua = (l) => { impostaLingua(l); setLingua(l); };
  /* La disponibilità del coach vive QUI, non dentro l'area coach: la
     modifica il coach, la legge il calendario di allocazione del pilota.
     Una sorgente sola — se stesse dentro AreaCoach sarebbe una seconda
     copia, e due copie della disponibilità significano prima o poi una
     doppia prenotazione. */
  const [dispCoach, setDispCoach] = useState(DISPONIBILITA_COACH_INIZIALE);
  const [stanzaCoach, setStanzaCoach] = useState(anyOf(null)); // sessione aperta dal lato coach
  const [coach, setCoach] = useState(null);
  const [note, setNote] = useState(PERCORSO.note);
  const [chatCoachId, setChatCoachId] = useState(""); // "" = nessuna chat aperta
  const [chatMessaggi, setChatMessaggiRaw] = useState(CHAT_THREADS); // { [coachId]: [...] }, condiviso: non si perde uscendo dalla chat
  const [chatLettiSnapshot, setChatLettiSnapshot] = useState({}); // { [coachId]: n. messaggi coach già letti l'ultima apertura }
  const [notificheEmail, setNotificheEmail] = useState(true); // punto 1: preferenza disattivabile
  const [bannerChiuso, setBannerChiuso] = useState({}); // { [coachId]: conteggio al momento della chiusura del banner }
  const [iracingCollegato, setIracingCollegato] = useState(false); // punto 2

  // iR del pilota per il matching: non e' piu' un filtro manuale, arriva
  // dall'account iRacing collegato (mock). Senza collegamento non c'e' un
  // iR verificato, quindi Cerca/Scheda spengono gli stati Consigliato/
  // Neutro/Avviso invece di calcolarli su un valore assunto
  const mia = iracingCollegato ? fasciaDaIr(PILOTA_DEMO.ir) : "b2";
  const miaIr = iracingCollegato ? String(PILOTA_DEMO.ir) : "";

  /* ---------------- portafoglio ore: stato condiviso, per coach ----------------
     Un'ora vale solo con il coach da cui è stata comprata: niente saldo unico,
     niente travaso tra coach. La mappa è coachId -> { disponibili,
     acquistateTotali }; ogni operazione riceve un coachId e tocca solo quella
     voce. Lifted qui (non su Percorso) perché Scheda (alloca prenotando),
     Percorso (mostra/gestisce) e AcquistoOre (accredita) sono fratelli:
     nessuno dei tre da solo può tenere questo stato.
     Il tetto di TETTO_ORE_MENSILI resta per persona, sommato su tutti i
     coach — non per singolo coach — quindi si controlla sul totale
     (oreDisponibiliTotali), non sulla singola voce della mappa. */
  const [walletPerCoach, setWalletPerCoach] = useState(() => ({
    [PERCORSO.coachAttualeId]: { disponibili: PERCORSO.oreResidue, acquistateTotali: PERCORSO.oreAcquistate },
  }));
  const [prenotazioni, setPrenotazioni] = useState(() =>
    PERCORSO.prenotazioni.map((p) => ({ ...p, ore: DURATA_SESSIONE_ORE, stato: "allocata" })));
  const [sessioniTotali, setSessioniTotali] = useState(PERCORSO.sessioniTotali);
  const [acquisto, setAcquisto] = useState(null); // { coach, offerta } quando l'acquisto e' in corso
  const [calendarioCoach, setCalendarioCoach] = useState(null); // coach il cui calendario di allocazione e' aperto, o null

  const walletDi = (coachId) => walletPerCoach[coachId] || { disponibili: 0, acquistateTotali: 0 };
  const oreDisponibiliTotali = Object.values(walletPerCoach).reduce((s, w) => s + anyOf(w).disponibili, 0);
  const oreAllocateDi = (coachId) =>
    prenotazioni.filter((p) => p.coachId === coachId && p.stato === "allocata").reduce((s, p) => s + p.ore, 0);

  const apriAcquistoOre = (coach, offerta) => setAcquisto(anyOf({ coach, offerta }));
  const chiudiAcquistoOre = () => setAcquisto(null);
  const apriCalendarioAllocazione = (coach) => setCalendarioCoach(anyOf(coach));
  const chiudiCalendarioAllocazione = () => setCalendarioCoach(null);

  const rimborsaCoach = (coachId, ore) =>
    setWalletPerCoach((prev) => {
      const attuale = prev[coachId] || { disponibili: 0, acquistateTotali: 0 };
      return { ...prev, [coachId]: { ...attuale, disponibili: attuale.disponibili + ore } };
    });

  // successo pagamento (simulato): accredita SOLO il coach dell'offerta
  // comprata, rispettando comunque il tetto totale (anche se il riepilogo lo
  // blocca già prima di arrivare qui). prezzo non serve al saldo ma resta
  // nella firma: e' quello che un vero Stripe manderebbe insieme alla conferma
  const accreditaOre = (coachId, ore, prezzo) => {
    setWalletPerCoach((prev) => {
      const totaleAttuale = Object.values(prev).reduce((s, w) => s + anyOf(w).disponibili, 0);
      const oreEffettive = Math.max(0, Math.min(ore, TETTO_ORE_MENSILI - totaleAttuale));
      const attuale = prev[coachId] || { disponibili: 0, acquistateTotali: 0 };
      return {
        ...prev,
        [coachId]: { disponibili: attuale.disponibili + oreEffettive, acquistateTotali: attuale.acquistateTotali + oreEffettive },
      };
    });
  };

  // allocare N slot dal calendario in un colpo solo: scala subito dal
  // portafoglio DI QUEL COACH. false se il saldo con quel coach non basta
  // per tutti gli slot scelti (il tetto mensile e' gia' rispettato per
  // costruzione: walletOre non puo' mai superarlo, vedi accreditaOre) —
  // cosi' CalendarioAllocazione sa di non mostrare lo step "successo"
  const allocaSlot = (coach, slots) => {
    if (slots.length === 0) return false;
    if (walletDi(coach.id).disponibili < slots.length) return false;
    setWalletPerCoach((prev) => ({
      ...prev,
      [coach.id]: { ...prev[coach.id], disponibili: prev[coach.id].disponibili - slots.length },
    }));
    setPrenotazioni((prev) => [
      ...prev,
      ...slots.map((s, i) => ({
        id: `p-${Date.now()}-${i}`, data: s.giornoIso,
        coachId: coach.id, orario: s.oraLabel, ore: DURATA_SESSIONE_ORE, stato: "allocata",
      })),
    ]);
    return true;
  };

  // spostare non tocca il saldo: muove solo lo slot
  const spostaSessione = (id, nuovoSlot) =>
    setPrenotazioni((prev) => prev.map((p) => (p.id === id ? { ...p, orario: nuovoSlot } : p)));

  // cancellare: rimborso pieno al portafoglio DI QUEL COACH solo con piu' di
  // FINESTRA_CANCELLAZIONE_ORE di preavviso (e il coach non viene pagato);
  // sotto quella soglia l'ora resta scalata e il coach viene comunque pagato
  // per lo slot bloccato
  const cancellaSessione = (id) => {
    const p = prenotazioni.find((x) => x.id === id);
    if (!p) return;
    if (oreAllaSessione(p) >= FINESTRA_CANCELLAZIONE_ORE) {
      rimborsaCoach(p.coachId, p.ore);
      setPrenotazioni((prev) => prev.filter((x) => x.id !== id));
    } else {
      setPrenotazioni((prev) => prev.map((x) => (x.id === id ? { ...x, stato: "cancellata-addebitata" } : x)));
    }
  };

  // sospendere un coach = cancellare tutte le sue sessioni allocate, con la
  // stessa regola di rimborso della cancellazione singola
  const sospendiTuttoConCoach = (coachId) => {
    prenotazioni
      .filter((p) => p.coachId === coachId && p.stato === "allocata")
      .forEach((p) => cancellaSessione(p.id));
  };

  // no-show del coach: verifica manuale in questo giro (la stanza sessione
  // non traccia ancora le presenze). L'ora resta congelata, ne' persa ne'
  // restituita, finche' non si risolve la contestazione
  const segnalaNoShow = (id) =>
    setPrenotazioni((prev) => prev.map((p) => (p.id === id ? { ...p, stato: "contestazione" } : p)));

  // risolve una contestazione aperta — oggi cliccato a mano dal pilota per la
  // demo, ma è la stessa funzione che va richiamata in automatico appena la
  // stanza sessione saprà dire "pilota presente, coach assente" da sola
  const risolviContestazione = (id, esito) => {
    const p = prenotazioni.find((x) => x.id === id);
    if (!p) return;
    if (esito === "no-show") rimborsaCoach(p.coachId, p.ore); // restituzione piena, il coach non viene pagato
    setPrenotazioni((prev) => prev.filter((x) => x.id !== id));
  };

  const onTerminaSessione = (id) => {
    setSessioniTotali((n) => n + 1);
    setPrenotazioni((prev) => prev.map((p) => (p.id === id ? { ...p, stato: "svolta" } : p)));
  };

  useEffect(() => { window.scrollTo(0, 0); }, [pagina, tab, tabCoach, coach, chatCoachId, stanzaCoach]);

  /* ===================== modalità live (backend collegato) =====================
     Il browser chiede e mostra: saldi, sessioni e regole arrivano dal
     server dopo ogni operazione, niente viene ricalcolato qui. */
  const [utente, setUtente] = useState(anyOf(null));
  // telemetria: chi la usa lo decide il server (coach gratis, piloti con l'abbonamento)
  const [teleAcc, setTeleAcc] = useState(anyOf(null));
  const ritornoAbb = useRef("");
  const caricaTeleAcc = () => api("GET", `/api/tele/accesso${ritornoAbb.current === "ok" ? "?allinea=1" : ""}`)
    .then(setTeleAcc).catch(() => setTeleAcc({ attiva: false }));
  useEffect(() => {
    if (!modoLive || !utente) { setTeleAcc(null); return; }
    caricaTeleAcc();
  }, [utente?.id]);
  const teleAttiva = !!teleAcc?.attiva;
  const [accountEliminato, setAccountEliminato] = useState(false);
  const [avvio, setAvvio] = useState(modoLive); // true finché non sappiamo se c'è una sessione
  const [beta, setBeta] = useState(false); // accesso anticipato, dal server
  const [caricando, setCaricando] = useState(false);
  const [erroreLive, setErroreLive] = useState(anyOf(null));
  const [esitoAcquisto, setEsitoAcquisto] = useState(anyOf(null)); // ritorno dal Checkout
  const [tokenReimposta, setTokenReimposta] = useState(""); // link dell'email di recupero
  const [tokenPromemoria, setTokenPromemoria] = useState(""); // link "non voglio più promemoria"
  const [, setVersione] = useState(0);
  const ridisegna = () => setVersione((v) => v + 1);

  const caricaPilota = async () => {
    const [coaches, port, sess, perc_, prof] = await Promise.all([
      api("GET", "/api/coach"), api("GET", "/api/pilota/portafoglio"), api("GET", "/api/pilota/sessioni"), api("GET", "/api/pilota/percorso"),
      api("GET", "/api/pilota/profilo").catch(() => null),
    ]);
    // targa salvata sul server: è la stessa che vede il coach
    if (prof) {
      const numero = prof.numero || numeroDa(prof.nome || ""), banda = prof.banda || "";
      targaSalvata.current = `${numero}|${banda}`;
      setIdentitaPilota((x) => ({ ...x, numero, banda }));
    }
    COACHES.splice(0, COACHES.length, ...coaches.map(adattaCoach));
    // coach con ore ma non più in catalogo: restano visibili nel portafoglio
    for (const w of port.per_coach) if (!COACHES.some((c) => c.id === w.coach_id))
      COACHES.push(anyOf(adattaCoach({ id: w.coach_id, nome: w.coach_nome, bio: "", vetture: [], lingue: [], fascia_dichiarata: null, offerte: [] })));
    const w = {};
    for (const x of port.per_coach) w[x.coach_id] = { disponibili: x.ore, acquistateTotali: x.ore };
    setWalletPerCoach(w);
    const ora = new Date();
    const pren = sess.map((x) => adattaSessione(x, ora)).filter(Boolean);
    setPrenotazioni(pren);
    setSessioniTotali(sess.filter((x) => x.stato === "confermata").length);
    // coach attuale = quello della prossima sessione, altrimenti dell'ultima
    const futura = [...sess].reverse().find((x) => x.stato === "allocata" && new Date(x.inizio) > ora);
    const attuale = futura || sess[0];
    LIVE_PERCORSO.coachAttualeId = attuale ? attuale.coach_id : (port.per_coach[0]?.coach_id ?? null);
    const conAttuale = sess.filter((x) => x.coach_id === LIVE_PERCORSO.coachAttualeId && x.stato !== "cancellata");
    LIVE_PERCORSO.sessioniConAttuale = conAttuale.filter((x) => x.stato === "confermata").length;
    LIVE_PERCORSO.dalCoachAttuale = conAttuale.length ? isoLocale(new Date(conAttuale[conAttuale.length - 1].inizio)) : isoLocale(ora);
    LIVE_PERCORSO.storicoCoach = [];
    setNote([
      ...perc_.note.map((n) => ({ id: n.id, data: isoLocale(new Date(n.creata_il)), titolo: n.argomento || t("Nota del coach"), testo: n.testo, tipo: "nota", coachId: n.coach_id, live: true })),
      ...perc_.compiti.map((c) => ({ id: c.id, data: isoLocale(new Date(c.creato_il)), titolo: c.testo, testo: c.testo, tipo: "compito", fatto: c.fatto, coachId: c.coach_id, live: true })),
    ]);
    ridisegna();
  };

  // ogni operazione: chiede al server, poi ricarica lo stato vero
  const esegui = async (fn, ricarica = true) => {
    setErroreLive(null);
    try {
      const r = await fn();
      if (ricarica && ruolo === "pilota") await caricaPilota();
      return r;
    } catch (e) {
      setErroreLive(e);
      throw e;
    }
  };

  const avviaSessione = async (u, r: any = null) => {
    setUtente(u);
    const ruoloScelto = r && u.ruoli.includes(r) ? r : (u.ruoli.includes("pilota") ? "pilota" : u.ruoli.includes("coach") ? "coach" : "admin");
    setRuolo(ruoloScelto);
    setPagina("app"); setCoach(null);
    setTab("home"); setTabCoach("oggi");
    if (ruoloScelto === "pilota") {
      setCaricando(true);
      try { await caricaPilota(); } catch (e) { setErroreLive(e); } finally { setCaricando(false); }
    }
  };

  useEffect(() => {
    if (!modoLive) return;
    const via = suUscita(() => { setUtente(null); setPagina("login"); setErroreLive({ cosa: "La sessione è scaduta.", azione: "Accedi di nuovo." }); });
    const eliminato = () => { setUtente(null); setCoach(null); setPagina("home"); setAccountEliminato(true); window.scrollTo(0, 0); };
    window.addEventListener("corda-account-eliminato", eliminato);
    (async () => {
      try { const r = await api("GET", "/api/regole"); applicaRegole(r); setBeta(!!r.accesso_anticipato); } catch (e) { setErroreLive(e); }
      const q = new URLSearchParams(window.location.search);
      const acq = q.get("acquisto");
      if (acq) {
        setEsitoAcquisto({ id: acq, esito: q.get("esito") });
        window.history.replaceState(null, "", window.location.pathname);
      }
      const abb = q.get("abbonamento");
      if (abb) { ritornoAbb.current = abb; window.history.replaceState(null, "", window.location.pathname); }
      const reimp = q.get("reimposta");
      if (reimp) { setTokenReimposta(reimp); window.history.replaceState(null, "", window.location.pathname); setAvvio(false); return; }
      const prom = q.get("promemoria");
      if (prom) { setTokenPromemoria(prom); window.history.replaceState(null, "", window.location.pathname); setAvvio(false); return; }
      const ritornoStripe = q.get("stripe");
      if (ritornoStripe) window.history.replaceState(null, "", window.location.pathname);
      if (haToken()) {
        try {
          const u = await api("GET", "/api/io");
          if (ritornoStripe && u.ruoli.includes("coach")) {
            // al ritorno da Stripe si rilegge lo stato della verifica
            if (ritornoStripe === "ritorno") await api("POST", "/api/coach-area/stripe/aggiorna", { corpo: {} }).catch(() => {});
            await avviaSessione(u, "coach");
            setTabCoach("compensi");
          } else {
            await avviaSessione(u);
            if (abb && u.ruoli.includes("pilota")) setTab("telemetria");
          }
        } catch { /* token scaduto: si resta fuori */ }
      }
      setAvvio(false);
    })();
    return () => { via(); window.removeEventListener("corda-account-eliminato", eliminato); };
  }, []);

  const accedi = async ({ email, password }) => {
    const r = await api("POST", "/api/auth/accesso", { corpo: { email, password } });
    salvaToken(r.token);
    const ruoli = r.utente.ruoli || [];
    // si entra solo nell'area scelta. Un amministratore senza il ruolo pilota
    // può entrare dalla scheda pilota (va all'amministrazione), mai da quella coach.
    if (ruolo && !ruoli.includes(ruolo) && !(ruolo === "pilota" && ruoli.includes("admin"))) {
      await api("POST", "/api/auth/uscita").catch(() => {});
      salvaToken(null);
      const altro = ruolo === "pilota" ? "coach" : "pilota";
      throw ruoli.includes(altro)
        ? { cosa: t(altro === "coach" ? "Questo account è registrato come coach." : "Questo account è registrato come pilota."),
            azione: t(altro === "coach" ? "Scegli «Sono un coach» e accedi di nuovo." : "Scegli «Sono un pilota» e accedi di nuovo.") }
        : { cosa: t("Questo account non ha accesso a quest'area."), azione: t("Scegli l'altra sezione e accedi di nuovo.") };
    }
    await avviaSessione(r.utente, ruolo);
  };
  const registraPilota = async ({ nome, email, password }) => {
    const r = await api("POST", "/api/auth/registrazione", { corpo: { nome, email, password, accetto_termini: true, ruolo: "pilota", lingua,
      fuso: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Rome" } });
    salvaToken(r.token);
    await avviaSessione(r.utente, "pilota");
  };
  const registraCoach = async (dati) => {
    const r = await api("POST", "/api/auth/registrazione", { corpo: { ...dati, accetto_termini: true, ruolo: "coach", lingua,
      fuso: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Rome" } });
    salvaToken(r.token);
    setUtente(r.utente);
  };

  // ---- operazioni del pilota, versione live ----
  const allocaLive = async (c, slots) => {
    const inizi = slots.map((x) => { const [y, m, g] = x.giornoIso.split("-").map(Number); return new Date(y, m - 1, g, x.ora).toISOString(); });
    await esegui(() => api("POST", "/api/pilota/sessioni", { corpo: { coach_id: c.id, inizi }, idempotente: true }));
    return true;
  };
  const spostaLive = (id, nuovoInizioIso) =>
    esegui(() => api("POST", `/api/sessioni/${id}/sposta`, { corpo: { inizio: nuovoInizioIso }, idempotente: true })).catch(() => {});
  const cancellaLive = (id) => esegui(() => api("POST", `/api/sessioni/${id}/cancella`, { corpo: {}, idempotente: true })).catch(() => {});
  const noShowLive = (id) => esegui(() => api("POST", `/api/sessioni/${id}/contesta`, { corpo: { no_show: true, motivo: "" }, idempotente: true })).catch(() => {});
  // dalla stanza: l'errore torna a chi chiama, che lo mostra lì
  const confermaStanza = async (id) => {
    await api("POST", `/api/sessioni/${id}/conferma`, { corpo: {}, idempotente: true });
    await caricaPilota().catch(setErroreLive);
  };
  const confermaLive = (id) => esegui(() => api("POST", `/api/sessioni/${id}/conferma`, { corpo: {}, idempotente: true })).catch(() => {});
  const sospendiLive = async (coachId) => {
    for (const p of prenotazioni.filter((x) => x.coachId === coachId && x.stato === "allocata"))
      await esegui(() => api("POST", `/api/sessioni/${p.id}/cancella`, { corpo: {}, idempotente: true }), false).catch(() => {});
    await caricaPilota().catch(setErroreLive);
  };

  const vaiLogin = (r, nuovo = false) => {
    // dalla vetrina: il tasto Indietro di Safari riporta ai coach
    if (location.hash === "#coach") history.pushState(null, "", location.pathname + location.search);
    setRuolo(r); setLoginNuovo(nuovo); setPagina("login"); window.scrollTo(0, 0);
  };
  const vaiVetrina = () => { if (location.hash !== "#coach") history.pushState(null, "", "#coach"); setPagina("coach"); window.scrollTo(0, 0); };
  const vaiCandidatura = () => setPagina("candidatura");
  const entra = () => { setPagina("app"); setTab(ruolo === "coach" ? "dash" : "cerca"); setCoach(null); };
  const esci = () => {
    setPagina("home"); setCoach(null);
    if (modoLive && utente) {
      api("POST", "/api/auth/uscita").catch(() => {});
      salvaToken(null); setUtente(null);
    }
  };

  const aggiornaMessaggi = (coachId, updater) =>
    setChatMessaggiRaw((prev) => ({ ...prev, [coachId]: updater(prev[coachId] || []) }));

  const apriChat = (coachId) => {
    setChatCoachId(coachId);
    const totaleCoach = (chatMessaggi[coachId] || []).filter((m) => m.da === "coach").length;
    setChatLettiSnapshot((prev) => ({ ...prev, [coachId]: totaleCoach }));
  };
  const nonLettiPer = (coachId) => nonLettiDi(coachId, chatMessaggi, chatLettiSnapshot);

  // demo: simula l'arrivo di un messaggio dal coach mentre il pilota non ha
  // quella chat aperta — serve a mostrare badge + email raggruppata (punto 1)
  const simulaMessaggioCoach = (coachId, testo) => {
    aggiornaMessaggi(coachId, (prev) => [
      ...prev,
      { id: `sim-${Date.now()}`, da: "coach", testo, quando: new Date().toISOString(), letto: false },
    ]);
    inviaPushNotifica(coachId, testo); // gancio per dopo, oggi non fa nulla
  };

  // il coach con un'email (mock) ancora da mostrare: notifiche attive, non
  // letto sopra quanto già chiuso per quel thread — un solo banner alla volta
  const coachDaNotificare = notificheEmail
    ? COACHES.find((c) => nonLettiPer(c.id) > (bannerChiuso[c.id] || 0))
    : undefined;
  const chiudiBanner = (coachId) => setBannerChiuso((prev) => ({ ...prev, [coachId]: nonLettiPer(coachId) }));

  const [benvenutoChiuso, setBenvenutoChiuso] = useState(0);
  const mostraBenvenuto = modoLive && !!utente && ACCESSO_ANTICIPATO && pagina === "app" && (ruolo === "pilota" || ruolo === "coach")
    && benvenutoChiuso >= 0 && !benvenutoVisto(utente.id, ruolo);
  const guida = useGuida(modoLive && !!utente && pagina === "app" && ruolo !== "admin");
  const sezioneGuida = ruolo === "pilota" ? (tab !== "home" && !coach ? `p_${tab}` : "") : ruolo === "coach" && !stanzaCoach && tabCoach !== "oggi" ? `c_${tabCoach}` : "";
  return (
    <GuidaCtx.Provider value={guida}>
    <div className="crd">
      <style>{CSS}</style>

      <header className="nav">
        <div className="w navin">
          <button className="brand" onClick={() => (modoLive && utente ? (setTab("home"), setTabCoach("oggi"), setCoach(null)) : esci())}><img className="brandLogo" src="/logo-corda.png" alt="CORDA Racing Academy" width="549" height="120" /></button>
          {pagina === "app" && ruolo === "pilota" && (
            <button className="identita" onClick={() => { setTab("scheda"); setCoach(null); }}>
              <b>{modoLive ? utente?.nome : tr(PILOTA_DEMO.nome)}</b>{" "}
              {modoLive ? null : iracingCollegato
                ? <>· {tr(PILOTA_DEMO.ir)}{" "}{t("iR")}{" "}<span className="irTag ok">{t("Verificato")}</span></>
                : <span className="irTag">{t("Collega iRacing")}</span>}
            </button>
          )}
          {(pagina === "home" || pagina === "coach") && (
            <nav className="navlinks">
              <button data-on={pagina === "coach" ? "1" : "0"} onClick={vaiVetrina}>{t("I coach")}</button>
              <button onClick={() => { if (pagina !== "home") { setPagina("home"); setTimeout(() => document.getElementById("come")?.scrollIntoView({ behavior: "smooth" }), 50); } else document.getElementById("come")?.scrollIntoView({ behavior: "smooth" }); }}>{t("Come funziona")}</button>
              <button onClick={vaiCandidatura}>{t("Per i coach")}</button>
            </nav>
          )}
          <div className="navcta">
            <label className="lingSel">
              <span aria-hidden="true">{lingua.toUpperCase()}<svg width="9" height="6" viewBox="0 0 9 6"><path d="M1 1l3.5 3.5L8 1" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg></span>
              <select aria-label={t("Lingua del sito")} value={lingua} onChange={(e) => cambiaLingua(e.target.value)}>
                {LINGUE_SITO.map((l) => <option key={l.codice} value={l.codice} lang={l.codice}>{l.nome}</option>)}
              </select>
            </label>
            {pagina === "app" && modoLive && utente && utente.ruoli.length > 1 && (
              <select aria-label={t("Area")} value={ruolo} style={{ minHeight: 40 }}
                      onChange={(e) => { const r = e.target.value; if (r === "pilota") avviaSessione(utente, "pilota"); else { setRuolo(r); setTabCoach("oggi"); setCoach(null); } }}>
                {utente.ruoli.map((r) => <option key={r} value={r}>{r === "pilota" ? t("Area pilota") : r === "coach" ? t("Area coach") : t("Amministrazione")}</option>)}
              </select>
            )}
            {pagina === "app" && guida && (
              <button className="b b-ghost guidaBtn" aria-label={t("Guida")} aria-pressed={guidaAperta} onClick={() => { setGuidaAperta(!guidaAperta); window.scrollTo(0, 0); }}>?</button>
            )}
            {pagina === "app" ? (
              <button className="b b-ghost" onClick={esci}>{t("Esci")}</button>
            ) : (
              <>
                <button className="b b-ghost" onClick={() => vaiLogin("pilota")}>{t("Accedi")}</button>
                <button className="b b-rosso" onClick={() => vaiLogin("pilota")}>{t("Inizia")}</button>
              </>
            )}
          </div>
        </div>
      </header>

      {beta && !docLegale && !avvio && !tokenReimposta && !tokenPromemoria && (
        <BannerAnticipato coach={pagina === "candidatura" || (pagina === "app" && ruolo === "coach")} email={utente?.email || ""} />
      )}
      {erroreLive && (
        <div className="w erroreFisso"><ErroreBox e={erroreLive} onChiudi={() => setErroreLive(null)} /></div>
      )}
      {accountEliminato && pagina === "home" && (
        <div className="w" style={{ marginTop: 16 }}>
          <div className="notaBox" role="status"><p><b>{t("Account eliminato.")}</b>{" "}{t("I tuoi dati personali sono stati cancellati e ti abbiamo mandato un'email di conferma.")}</p></div>
        </div>
      )}
      {docLegale && <PaginaLegale doc={docLegale} vai={apriLegale} indietro={chiudiLegale} />}
      {/* il resto resta montato (moduli compilati compresi) mentre si leggono i testi legali */}
      <div style={docLegale ? { display: "none" } : undefined}>
      {avvio && <Caricamento />}
      {!avvio && tokenPromemoria && <GestionePromemoria token={tokenPromemoria} fatto={() => setTokenPromemoria("")} />}
      {!avvio && tokenReimposta && <ReimpostaPassword token={tokenReimposta} fatto={() => { setTokenReimposta(""); vaiLogin("pilota"); }} />}
      {!avvio && !tokenReimposta && !tokenPromemoria && esitoAcquisto && (
        <EsitoAcquisto esito={esitoAcquisto} loggato={!!utente}
                       chiudi={() => { setEsitoAcquisto(null); if (utente) { setTab("percorso"); caricaPilota().catch(setErroreLive); } else vaiLogin("pilota"); }} />
      )}
      {!avvio && !tokenReimposta && !tokenPromemoria && !esitoAcquisto && pagina === "home" && <Home vaiLogin={vaiLogin} vaiCandidatura={vaiCandidatura} vaiVetrina={vaiVetrina} />}
      {!avvio && !tokenReimposta && !tokenPromemoria && !esitoAcquisto && pagina === "coach" && <VetrinaCoach vaiRegistrazione={() => vaiLogin("pilota", true)} vaiCandidatura={vaiCandidatura} />}
      {!avvio && !tokenReimposta && !tokenPromemoria && !esitoAcquisto && pagina === "login" && <Login key={loginNuovo ? "nuovo" : "accedi"} nuovoIniziale={loginNuovo} ruolo={ruolo} setRuolo={setRuolo} entra={entra}
                                     accedi={accedi} registraPilota={registraPilota} vaiCandidatura={vaiCandidatura} />}
      {!avvio && !tokenReimposta && !tokenPromemoria && !esitoAcquisto && pagina === "candidatura" && <Candidatura chiudi={esci} vaiLoginCoach={() => (modoLive && utente ? avviaSessione(utente, "coach") : vaiLogin("coach"))} registraCoach={registraCoach} />}

      {!avvio && !tokenReimposta && !tokenPromemoria && !esitoAcquisto && pagina === "app" && caricando && <Caricamento />}
      {!avvio && !tokenReimposta && !tokenPromemoria && !esitoAcquisto && pagina === "app" && !caricando && mostraBenvenuto && (
        <BenvenutoAnticipato ruolo={ruolo} nome={utente.nome} email={utente.email}
          vai={(dove) => { if (ruolo === "coach") setTabCoach(dove); else { setTab(dove); setCoach(null); } }}
          chiudi={() => { try { localStorage.setItem(chiaveBenvenuto(utente.id, ruolo), "1"); } catch {} setBenvenutoChiuso((n) => n + 1); }} />
      )}
      {!avvio && !tokenReimposta && !tokenPromemoria && !esitoAcquisto && pagina === "app" && !caricando && !mostraBenvenuto && (
        <>
          <div className="appbar">
            <div className="w appbarin">
              {ruolo === "admin" ? (
                <button data-on="1">{t("Amministrazione")}</button>
              ) : ruolo === "pilota" ? (
                <>
                  <button data-on={tab === "home" ? "1" : "0"} onClick={() => { setTab("home"); setCoach(null); }}>{t("Home")}</button>
                  <button data-on={tab === "cerca" ? "1" : "0"} onClick={() => { setTab("cerca"); setCoach(null); }}>{t("Cerca coach")}</button>
                  <button data-on={tab === "percorso" ? "1" : "0"} onClick={() => { setTab("percorso"); setCoach(null); }}>{t("Il mio percorso")}</button>
                  {modoLive && <button data-on={tab === "materiali" ? "1" : "0"} onClick={() => { setTab("materiali"); setCoach(null); }}>{t("Materiali")}</button>}
                  {modoLive && <button data-on={tab === "telemetria" ? "1" : "0"} onClick={() => { setTab("telemetria"); setCoach(null); }}>{t("Telemetria")}</button>}
                  {STAT_ALLIEVI && <button data-on={tab === "risultati" ? "1" : "0"} onClick={() => { setTab("risultati"); setCoach(null); }}>{t("I miei risultati")}</button>}
                  <button className="schedaTab" data-on={tab === "scheda" ? "1" : "0"}
                          onClick={() => { setTab("scheda"); setCoach(null); }}>{t("Scheda Pilota")}</button>
                </>
              ) : (
                <>
                  {[["oggi", t("Home")], ["allievi", t("Allievi")], ["agenda", t("Agenda")],
                    ["offerte", t("Offerte")], ["profilo", t("Profilo")], ...(modoLive ? [["pagina", t("Settimana")], ["file", t("File")]] : []), ...(modoLive && teleAttiva ? [["telemetria", t("Telemetria")]] : []), ["messaggi", t("Messaggi")],
                    ["compensi", t("Compensi")], ["risultati", t("Risultati")], ["piani", t("Piani")]].map(([k, l]) => (
                    <button key={k} data-on={tabCoach === k ? "1" : "0"}
                            onClick={() => { setTabCoach(k); setStanzaCoach(null); }}>{tr(l)}</button>
                  ))}
                  <span className="esci">{modoLive ? utente?.nome : tr(COACHES[0].nome)}</span>
                </>
              )}
            </div>
          </div>

          {guidaAperta && guida && (
            <PannelloGuida area={ruolo === "coach" ? "coach" : "pilota"} chiudi={() => setGuidaAperta(false)}
                           vai={() => { setGuidaAperta(false); setTab("home"); setTabCoach("oggi"); setCoach(null); }} />
          )}
          <div style={guidaAperta ? { display: "none" } : undefined}>
          {sezioneGuida && <Suggerimento key={sezioneGuida} sezione={sezioneGuida} />}
          {!modoLive && ruolo === "pilota" && coachDaNotificare && (
            <div className="emailBanner">
              <div className="w emailBannerin">
                <span>
                  📧 <b>{t("(demo)")}</b>{" "}{t("Email inviata: hai")}{" "}{tr(nonLettiPer(coachDaNotificare.id))}{" "}{t("nuov")}{nonLettiPer(coachDaNotificare.id) === 1 ? t("o messaggio") : t("i messaggi")}{" "}{t("da")}{" "}{tr(coachDaNotificare.nome)}.
                </span>
                <button className="apriBanner" onClick={() => { apriChat(coachDaNotificare.id); setTab("percorso"); }}>{t("Apri")}</button>
                <button className="chiudiBanner" onClick={() => chiudiBanner(coachDaNotificare.id)} aria-label={t("Chiudi")}>×</button>
              </div>
            </div>
          )}

          {ruolo === "pilota" && chatCoachId && modoLive && (
            <ChatLive coachId={chatCoachId} pilotaId={utente?.id} io={utente?.id}
                      nomeAltro={(COACHES.find((c) => String(c.id) === String(chatCoachId)) || { nome: "" }).nome} chiudi={() => setChatCoachId("")} />
          )}
          {ruolo === "pilota" && chatCoachId && !modoLive && (
            <Chat coachId={chatCoachId} chiudi={() => setChatCoachId("")} note={note} setNote={setNote}
                  messaggi={chatMessaggi} setMessaggi={aggiornaMessaggi}
                  notificheEmail={notificheEmail} setNotificheEmail={setNotificheEmail} />
          )}
          {ruolo === "pilota" && !chatCoachId && acquisto && ACCESSO_ANTICIPATO && (
            <AttesaAcquisto coach={anyOf(acquisto).coach} emailIniziale={utente?.email || ""} onChiudi={chiudiAcquistoOre} />
          )}
          {ruolo === "pilota" && !chatCoachId && acquisto && !ACCESSO_ANTICIPATO && (
            <AcquistoOre coach={anyOf(acquisto).coach} offerta={anyOf(acquisto).offerta}
                         walletCoach={walletDi(anyOf(acquisto).coach.id).disponibili}
                         oreDisponibiliTotali={oreDisponibiliTotali}
                         onSuccesso={(ore, prezzo) => (modoLive ? caricaPilota().catch(setErroreLive) : accreditaOre(anyOf(acquisto).coach.id, ore, prezzo))}
                         onChiudi={chiudiAcquistoOre} />
          )}
          {ruolo === "pilota" && !chatCoachId && !acquisto && calendarioCoach && (
            <CalendarioAllocazione coach={calendarioCoach}
                       walletOre={walletDi(anyOf(calendarioCoach).id).disponibili}
                       disponibilita={anyOf(calendarioCoach).id === COACH_DEMO_ID ? dispCoach : null}
                       prenotazioni={prenotazioni} fusoPilota={FUSO_PILOTA_DEFAULT}
                       onConferma={modoLive ? allocaLive : allocaSlot} chiudi={chiudiCalendarioAllocazione}
                       vaiPercorso={() => { chiudiCalendarioAllocazione(); setCoach(null); setTab("percorso"); }} />
          )}
          {ruolo === "pilota" && !chatCoachId && !acquisto && !calendarioCoach && tab === "home" && (
            <HomePilota nome={modoLive ? utente?.nome : ""} walletPerCoach={walletPerCoach} prenotazioni={prenotazioni} note={note}
                        vai={(k) => { setTab(k); setCoach(null); window.scrollTo(0, 0); }} />
          )}
          {ruolo === "pilota" && !chatCoachId && !acquisto && !calendarioCoach && tab === "cerca" && (coach
            ? <Scheda c={coach} mia={mia} miaIr={miaIr} iracingCollegato={iracingCollegato}
                       walletOre={walletDi(anyOf(coach).id).disponibili}
                       apriAcquistoOre={apriAcquistoOre} apriCalendario={apriCalendarioAllocazione}
                       chiudi={() => setCoach(null)}
                       vaiPercorso={() => { setCoach(null); setTab("percorso"); }} vediCoach={setCoach}
                       apriChat={apriChat} nonLettiDi={nonLettiPer} />
            : <Cerca apri={setCoach} mia={mia} miaIr={miaIr}
                      iracingCollegato={iracingCollegato} setIracingCollegato={setIracingCollegato} />)}
          {ruolo === "pilota" && !chatCoachId && !acquisto && !calendarioCoach && tab === "percorso" && (
            <Percorso vaiScheda={(co) => { setCoach(co); setTab("cerca"); }}
                      apriChat={apriChat} nonLettiDi={nonLettiPer} note={note} setNote={setNote}
                      iracingCollegato={iracingCollegato} setIracingCollegato={setIracingCollegato}
                      simulaMessaggioCoach={simulaMessaggioCoach}
                      walletPerCoach={walletPerCoach} oreDisponibiliTotali={oreDisponibiliTotali}
                      oreAllocateDi={oreAllocateDi}
                      prenotazioni={prenotazioni} sessioniTotali={sessioniTotali}
                      spostaSessione={modoLive ? spostaLive : spostaSessione} cancellaSessione={modoLive ? cancellaLive : cancellaSessione}
                      sospendiTuttoConCoach={modoLive ? sospendiLive : sospendiTuttoConCoach} segnalaNoShow={modoLive ? noShowLive : segnalaNoShow}
                      confermaSessione={confermaLive} ricarica={() => caricaPilota().catch(setErroreLive)}
                      confermaStanza={confermaStanza}
                      risolviContestazione={risolviContestazione} onTerminaSessione={onTerminaSessione}
                      apriAcquistoOre={apriAcquistoOre} apriCalendario={apriCalendarioAllocazione} />
          )}
          {ruolo === "pilota" && !chatCoachId && !acquisto && !calendarioCoach && tab === "materiali" && modoLive && <MaterialiPilota />}
          {ruolo === "pilota" && !chatCoachId && !acquisto && !calendarioCoach && tab === "telemetria" && modoLive && <TelemetriaPilota acc={teleAcc} ricarica={caricaTeleAcc} ritorno={ritornoAbb.current} />}
          {ruolo === "pilota" && !chatCoachId && !acquisto && !calendarioCoach && tab === "risultati" && (
            <Risultati iracingCollegato={iracingCollegato} setIracingCollegato={setIracingCollegato}
                       colore={coloreLinea(identitaPilota)} />
          )}
          {ruolo === "pilota" && !chatCoachId && !acquisto && !calendarioCoach && tab === "scheda" && (
            <>
              <SchedaPilota vaiPercorso={() => setTab("percorso")} identita={identitaPilota} setIdentita={setIdentitaPilota}
                            iracingCollegato={iracingCollegato} setIracingCollegato={setIracingCollegato} />
              {modoLive && <div className="w colonna"><EliminaAccount /></div>}
            </>
          )}
          {ruolo === "admin" && <AdminLive />}
          {ruolo === "coach" && (stanzaCoach
            ? <StanzaSessione prenotazione={stanzaCoach} coach={modoLive ? anyOf({ ...COACHES[0], nome: utente?.nome, id: utente?.id }) : COACHES[0]} lato="coach"
                              allievoNome={(ALLIEVI_COACH.find((a) => a.id === anyOf(stanzaCoach).allievoId) || {}).nome}
                              chiudi={() => setStanzaCoach(null)} onTermina={() => {}} />
            : modoLive ? <AreaCoachLive vista={tabCoach} setVista={setTabCoach} utente={utente} apriStanza={(s) => setStanzaCoach(anyOf(s))} />
            : <AreaCoach vista={tabCoach} setVista={setTabCoach}
                         note={note} setNote={setNote} prenotazioni={prenotazioni}
                         chatMessaggi={chatMessaggi} aggiornaMessaggi={aggiornaMessaggi}
                         walletPerCoach={walletPerCoach}
                         disponibilita={dispCoach} setDisponibilita={setDispCoach}
                         apriStanza={(s) => setStanzaCoach(anyOf(s))} />)}
          </div>
        </>
      )}
      </div>
      <footer className="w piedeLegale"><LinkLegali vai={apriLegale} /></footer>
    </div>
    </GuidaCtx.Provider>
  );
}

