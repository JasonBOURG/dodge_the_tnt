// ============================================================
//  SECTION 1 : CONSTANTES ET VARIABLES
//  "const" = valeur qui ne sera jamais réassignée
//  "let"   = variable dont la valeur changera pendant le jeu
// ============================================================

// Nombre de vies du joueur : 1 = la première collision termine la partie
const LIVES = 1;
// Tous les 10 points de score, le mode 2 envoie un mur complet au lieu d'un simple bloc
const INTERVAL_WALL = 10;
// Tous les 10 points de score, le jeu accélère un peu (voir la fin de play())
const INTERVAL_DIMINUE = 10;

// Réglages du boss pour chaque difficulté :
// - name         : nom affiché au-dessus de la grille
// - moveInterval : temps (en ms) entre deux déplacements (plus petit = boss plus rapide)
// - aggression   : probabilité (0 à 1) qu'il avance vers le joueur au lieu de bouger au hasard
// Le skin (image ronde) du boss est choisi dans le CSS selon le thème de la difficulté.
// C'est un objet : on lit un réglage avec BOSS_SETTINGS["easy"].name par exemple.
const BOSS_SETTINGS = {
    easy:   { name: "Roi de la Nuit", moveInterval: 800, aggression: 0.55 }, // lent, poursuit peu
    normal: { name: "Radahn",         moveInterval: 600, aggression: 0.70 }, // vitesse moyenne
    hard:   { name: "Messmer",        moveInterval: 450, aggression: 0.85 }  // rapide, poursuit presque toujours
};

// --- Références vers des éléments de la page HTML ---
// getElementById cherche l'élément qui a cet id dans le HTML et le stocke dans une variable.

const playButton = document.getElementById("play-button");               // bouton "Jouer"
const replayButton = document.getElementById("replay-button");           // bouton "Rejouer"
const leaderboardButton = document.getElementById("leaderboard-button"); // bouton "Classement"
// getElementsByClassName renvoie une LISTE de tous les éléments ayant cette classe

const goBackButton = document.getElementsByClassName("go-back-button");
const scoreDisplay = document.getElementById("score");                   // texte "Score: 0"
const gameTable = document.getElementById("game-table");                 // le tableau de la grille

// Zone de texte qui affiche le nom du boss
const bossNameDisplay = document.getElementById("boss-name");

// Liste <ol> qui affiche le classement
const leaderboard = document.getElementById("leaderboard");

// Sélecteur de difficulté
const difficultySelect = document.getElementById("difficulty");

// Sélecteur de mode de jeu
const modeSelect = document.getElementById("mode");

// Affiche l'élément dans la console du navigateur (F12) : sert au débogage
console.log(modeSelect);

// Ajout du son
// new Audio("chemin") charge un fichier son ; il sera joué plus tard avec .play()
const soundMove = new Audio("./ressources/audio/Step_Sound.mp3");       // déplacement du joueur
const soundCollision = new Audio("./ressources/audio/Collision.mp3");   // joueur touché
const soundGameOver = new Audio("./ressources/audio/Game_Over.mp3");    // fin de partie
const soundScore = new Audio("./ressources/audio/Time_Point_Sound.mp3");    // points gagnés

// État du jeu : "menu", "init" (préparation), "playing" (en jeu) ou "gameover"
let state = "menu";

let lastRow;                  // dernière ligne de la grille : c'est là que se déplace le joueur
let gameInterval;             // minuterie principale (score + création des obstacles)
let obstaclesIntervals = [];  // liste des minuteries de chaque obstacle qui tombe
let classement = [];          // liste des scores de la session : [[nom, score], ...]
let player;                   // le joueur de la partie en cours

// Le boss (les boss changent en fonction des difficultés) de la partie et la minuterie qui le fait bouger
let boss;
let bossInterval;


// ============================================================
//  SECTION 2 : CLASSE PLAYER (le joueur)
//  Ici : chaque partie fabrique un nouveau joueur avec "new Player(...)".
// ============================================================

class Player {
    // constructor : exécuté automatiquement quand on écrit "new Player(...)"
    // initialPosition = numéro de la colonne de départ ; lives = nombre de vies (1 par défaut)
    constructor(initialPosition, lives = 1) {
        this.position = initialPosition; // colonne actuelle (this = l'objet en cours de création)
        this.lives = lives;              // vies restantes
        this.score = 0;                  // score de départ

        // Création de l'élément HTML du joueur : un <div> qui n'est pas encore dans la page
        this.element = document.createElement("DIV");
        // On lui donne l'id "player" pour que le CSS puisse l'habiller (rond + image)
        this.element.setAttribute("id", "player");
    }

    // Déplace le joueur d'une colonne vers la gauche
    moveLeft() {
        // Math.max empêche de descendre sous 1 (le joueur ne sort pas de la grille à gauche)
        const newPosition = Math.max(this.position - 1, 1);
        // Case visée dans la dernière ligne
        const targetCell = lastRow.querySelector(`th:nth-child(${newPosition})`);

        // Si le boss occupe la case visée, le joueur ne s'y déplace pas :
        // le boss reste sur sa case (rien ne déborde de la grille) et le joueur est touché
        if (targetCell.querySelector("#boss")) {
            this.touchedByBoss();
            return;
        }

        // appendChild y déplace le joueur (un élément ne peut être qu'à un seul endroit)
        targetCell.appendChild(this.element);
        this.position = newPosition;
        colisionDetection();          // on vérifie si on vient de marcher sur un obstacle

        soundMove.currentTime = 0;    // remet le son au début (permet de le rejouer en rafale)
        soundMove.play();             // joue le son
    }

    // Déplace le joueur d'une colonne vers la droite
    moveRight() {
        // Math.min empêche de dépasser la dernière colonne (columnNumber)
        const newPosition = Math.min(this.position + 1, columnNumber);
        const targetCell = lastRow.querySelector(`th:nth-child(${newPosition})`);

        // Même règle qu'à gauche : on ne marche pas dans la case du boss
        if (targetCell.querySelector("#boss")) {
            this.touchedByBoss();
            return;
        }

        targetCell.appendChild(this.element);
        this.position = newPosition;
        colisionDetection();

        soundMove.currentTime = 0;
        soundMove.play();
    }

    // Le boss touche le joueur : défaite immédiate, quel que soit le nombre de vies.
    // Utilisée quand l'un des deux tente d'entrer dans la case de l'autre.
    touchedByBoss() {
        this.lives = 1;       // on force à 1 vie pour que loseLife() termine la partie
        this.loseLife();
    }

    // Appelée quand le joueur est touché
    loseLife() {
        soundCollision.currentTime = 0;
        soundCollision.play();

        this.lives--;                 // une vie en moins
        if (this.lives <= 0) {        // plus de vie : la partie est terminée
            gameOver();
        }
    }
}

// ============================================================
//  SECTION 3 : CLASSE BOSS
// ============================================================

// Class Boss
// Entité immortelle qui se déplace dans toute la grille, poursuit le joueur
// et esquive les obstacles. Les lignes et colonnes sont comptées à partir de 1
// (comme les :nth-child du CSS).

class Boss {
    // settings = les réglages du boss choisis dans BOSS_SETTINGS (nom, vitesse, agressivité)
    constructor(settings) {
        this.settings = settings;
        this.row = 1;   // ligne actuelle (1 = tout en haut)
        this.col = 1;   // colonne actuelle (1 = tout à gauche)

        // Élément HTML du boss (rond, avec son image : voir #boss dans le CSS)
        this.element = document.createElement("DIV");
        this.element.setAttribute("id", "boss");
    }

    // Renvoie la case (th) de la ligne/colonne demandée, ou null si on sort de la grille
    getCell(row, col) {
        // Si la ligne ou la colonne est hors de la grille, la case n'existe pas
        if (row < 1 || row > rowNumber || col < 1 || col > columnNumber) return null;
        // Sinon on cherche la ligne <tr> numéro "row", puis la case <th> numéro "col" dedans
        return gameTable.querySelector(`tr:nth-child(${row}) th:nth-child(${col})`);
    }

    // Place le boss dans une case et absorbe les obstacles qui s'y trouvent
    placeAt(row, col) {
        const cell = this.getCell(row, col);
        if (!cell) return;                 // case inexistante : on ne fait rien

        cell.appendChild(this.element);    // déplace le boss dans la case
        this.row = row;                    // on mémorise sa nouvelle position
        this.col = col;

        // Le boss est immortel : un obstacle qui le touche disparaît.
        // dataset.dead prévient la minuterie de l'obstacle de s'arrêter (voir verticalObstacle)
        // querySelectorAll renvoie TOUS les obstacles de la case (pas seulement le premier)
        for (const obstacle of cell.querySelectorAll(".obstacle")) {
            obstacle.dataset.dead = "1";   // marque l'obstacle comme "mort"
            obstacle.remove();             // le retire de la page
        }
    }

    // Une case est dangereuse si elle contient un obstacle
    // ou si un obstacle juste au-dessus va tomber dedans au prochain pas
    isDangerous(row, col) {
        const cell = this.getCell(row, col);
        if (!cell) return true;                          // hors grille : on considère "dangereux" (interdit)
        if (cell.querySelector(".obstacle")) return true; // un obstacle est déjà dans la case

        // Case située juste au-dessus (ligne - 1) : un obstacle y tombera dans la case actuelle
        const above = this.getCell(row - 1, col);
        // "!!" convertit le résultat en vrai/faux ; vrai si la case du dessus existe ET contient un obstacle
        return !!(above && above.querySelector(".obstacle"));
    }

    // Appelée à intervalle régulier : le boss choisit une case et s'y déplace
    update() {
        // Le joueur est toujours sur la dernière ligne
        const targetRow = rowNumber;            // ligne visée par le boss
        const targetCol = player.position;      // colonne visée = colonne actuelle du joueur

        // Déplacements possibles : rester, gauche, droite, haut, bas
        // Chaque paire est [changement de ligne, changement de colonne]
        const moves = [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]];
        const candidates = [];                  // cases où le boss peut aller

        // Pour chaque déplacement possible, on décompose la paire en dRow et dCol
        for (const [dRow, dCol] of moves) {
            const row = this.row + dRow;        // ligne d'arrivée
            const col = this.col + dCol;        // colonne d'arrivée

            if (!this.getCell(row, col)) continue; // hors de la grille : on passe au suivant

            // On évite les cases dangereuses qui ont un obstacle (esquive), sauf la case du joueur (c'est le but !)
            const isPlayerCell = row === targetRow && col === targetCol;
            if (!isPlayerCell && this.isDangerous(row, col)) continue;

            candidates.push({ row, col });      // case acceptable : on la garde
        }

        // Aucune case sûre : le boss reste où il est
        if (candidates.length === 0) return;

        let choice;                             // la case finalement choisie
        // Math.random() donne un nombre entre 0 et 1 : si < aggression, le boss poursuit
        if (Math.random() < this.settings.aggression) {
            // Poursuite : on garde la case qui rapproche le plus du joueur (distance de Manhattan)
            // Distance de Manhattan = écart en lignes + écart en colonnes
            const distance = (c) => Math.abs(c.row - targetRow) + Math.abs(c.col - targetCol);
            // On calcule la plus petite distance parmi toutes les cases possibles
            const best = Math.min(...candidates.map(distance));
            // On garde toutes les cases à égalité avec cette meilleure distance
            const bestOnes = candidates.filter((c) => distance(c) === best);
            // On en tire une au hasard (Math.floor arrondit vers le bas)
            choice = bestOnes[Math.floor(Math.random() * bestOnes.length)];
        } else {
            // Hésitation : déplacement au hasard parmi les cases sûres
            choice = candidates[Math.floor(Math.random() * candidates.length)];
        }

        // Si la case choisie est celle du joueur, le boss ne s'y déplace pas :
        // il reste sur sa case (sinon les deux ronds s'empilent et le boss déborde de la grille)
        // et la partie est perdue, comme si le boss avait touché le joueur
        if (choice.row === targetRow && choice.col === targetCol) {
            player.touchedByBoss();
            return;
        }

        this.placeAt(choice.row, choice.col);   // déplace réellement le boss
    }
}

// ============================================================
//  SECTION 4 : FONCTIONS PRINCIPALES DU JEU
// ============================================================

// Fonctions principales
// play() prépare et lance une partie complète
function play() {
    gameTable.innerHTML = "";   // vide la grille (efface l'ancienne partie)

    state = "init";             // le jeu est en cours de préparation

    const difficulty = difficultySelect.value;  // "easy", "normal" ou "hard"
    const modeDeJeu = modeSelect.value;         // "1", "2", "3" ou "4" (en texte)

    // Retire les anciennes classes de thème du <body> avant d'en mettre une nouvelle
    document.body.classList.remove("theme-easy", "theme-normal", "theme-hard");
    // Mise en place de l'environnement de jeu (taille de l'arène) et de l'arrière plan de jeu
    // Les variables columnNumber, rowNumber et interval n'ont pas de "let" : elles deviennent
    // des variables globales, donc utilisables dans toutes les fonctions du fichier.
    if (difficulty === "easy") {
        columnNumber = 9;   // nombre de colonnes de la grille
        rowNumber = 9;      // nombre de lignes
        interval = 350;     // délai (ms) entre deux vagues d'obstacles : plus petit = plus dur
        document.body.classList.add("theme-easy");     // active le thème CSS facile
    } else if (difficulty === "hard") {
        columnNumber = 5;   // grille étroite = moins de place pour esquiver
        rowNumber = 9;
        interval = 250;
        document.body.classList.add("theme-hard");
    } else {
        // Tout autre cas = "normal"
        columnNumber = 7;
        rowNumber = 9;
        interval = 300;
        document.body.classList.add("theme-normal");
    }

    // Math.ceil arrondit vers le haut : 9 colonnes -> 5 ; 7 -> 4 ; 5 -> 3 (colonne du milieu)
    const playerInitialPosition = Math.ceil(columnNumber / 2); // assignation de la position initiale du joueur

    // Construction de la grille
    for (let i = 0; i < rowNumber; i++) {
        // Crée une ligne <tr> et l'ajoute au tableau (appendChild renvoie l'élément ajouté)
        const row = gameTable.appendChild(document.createElement("tr"));
        for (let j = 0; j < columnNumber; j++) {
            // Crée une case <th> et l'ajoute à la ligne
            row.appendChild(document.createElement("th"));
        }
    }

    // On retient la dernière ligne (celle du joueur) et on lui donne un id
    lastRow = gameTable.querySelector("tr:last-child");
    lastRow.setAttribute("id", "last-row");

    // Création du joueur
    player = new Player(playerInitialPosition, LIVES);
    // On place son élément HTML dans la case de départ de la dernière ligne
    lastRow.querySelector(`th:nth-child(${playerInitialPosition})`).appendChild(player.element);

    // Création du boss : il démarre en haut au milieu de la grille
    // "||" = valeur de secours : si la difficulté est inconnue, on prend les réglages "normal"
    const bossSettings = BOSS_SETTINGS[difficulty] || BOSS_SETTINGS.normal;
    boss = new Boss(bossSettings);
    boss.placeAt(1, playerInitialPosition);   // ligne 1 (haut), même colonne que le joueur
    bossNameDisplay.textContent = "Boss : " + bossSettings.name;  // affiche son nom

    // Le boss se déplace à son propre rythme, indépendant de celui des obstacles
    // setInterval exécute la fonction à répétition, toutes les "moveInterval" millisecondes
    bossInterval = setInterval(() => boss.update(), bossSettings.moveInterval);

    scoreDisplay.textContent = "Score: 0";    // remet l'affichage du score à zéro

    // Colonne utilisée par le mode 3 pour que les murs "dérivent" doucement d'une vague à l'autre
    let randomCol = playerInitialPosition;

    state = "playing";    // la partie commence vraiment

    // Boucle principale : s'exécute toutes les "interval" ms (valeur lue au lancement)
    gameInterval = setInterval(() => {
        player.score++; // Score qui augmente avec le temps
        scoreDisplay.textContent = "Score: " + player.score;   // met à jour l'affichage

        // Le "%" donne le reste d'une division : score % 5 === 0 -> tous les 5 points
        if (player.score % 5 === 0) {
            soundScore.currentTime = 0;
            soundScore.play();
        }

        // Selon le mode choisi dans le menu, on crée des obstacles différents
        switch (modeDeJeu) {
            case "1":
                // Mode "Only blocks" : un bloc dans une colonne tirée au hasard entre 1 et columnNumber
                randomCol = Math.floor(Math.random() * columnNumber + 1);
                verticalObstacle(randomCol, interval / 2);   // interval/2 = vitesse de chute du bloc
                break;   // "break" sort du switch pour ne pas exécuter les cas suivants
            case "2":
                // Mode "Blocks + Walls"
                randomCol = Math.floor(Math.random() * columnNumber + 1);
                if (player.score % INTERVAL_WALL === 0) {
                    // Tous les 10 points : un mur complet avec un trou à randomCol
                    wallObstacle(randomCol, interval / 2);
                } else {
                    // Sinon : un simple bloc
                    verticalObstacle(randomCol, interval / 2);
                }
                break;
            case "3":
                // Mode "Only walls" : le trou se décale de -1, 0 ou +1 colonne à chaque vague
                randomCol = randomCol + Math.floor(Math.random() * 3) - 1;
                randomCol = Math.min(randomCol, columnNumber);   // pas au-delà de la dernière colonne
                randomCol = Math.max(randomCol, 1);              // pas avant la première colonne
                wallObstacle(randomCol, interval / 3);           // murs plus rapides (interval/3)
            // Mode "4" (Debug) : aucun cas ici, donc aucun obstacle : seul le boss est actif
        }

        // Tous les 10 points, on réduit "interval" de 5 ms (minimum 100 ms).
        // Attention : cette variable ne modifie que la vitesse de chute des NOUVEAUX obstacles,
        // car la minuterie du setInterval ci-dessus garde son délai de départ.
        if (player.score % INTERVAL_DIMINUE === 0) {
            interval = Math.max(100, interval - 5);
        }
    }, interval);
}

// Crée un mur : un obstacle dans toutes les colonnes SAUF "column" (le trou)
function wallObstacle(column, interval) {
    for (let i = 1; i <= columnNumber; i++) {
        if (i != column) {                                       // on saute la colonne du trou
            const obstacle = verticalObstacle(i, interval);      // crée un bloc dans la colonne i
            obstacle.classList.add("wall");                      // ajoute la classe "wall" (couleur du mur)
        }
    }
}

// Crée un obstacle qui tombe dans une colonne, ligne après ligne
// column = colonne de chute ; interval = temps (ms) entre deux descentes
function verticalObstacle(column, interval) {
    // Création de l'élément HTML de l'obstacle (pas encore affiché)
    const obstacle = document.createElement("DIV");
    obstacle.classList.add("obstacle");

    let i = 0;   // ligne actuelle de l'obstacle (0 = pas encore dans la grille)
    // Minuterie propre à cet obstacle : à chaque tick, il descend d'une ligne
    const obstacleMoveInterval = setInterval(() => {
        // Obstacle absorbé par le boss : on arrête sa minuterie et on la retire de la liste
        if (obstacle.dataset.dead) {
            clearInterval(obstacleMoveInterval);   // stoppe la minuterie
            
            obstaclesIntervals.splice(obstaclesIntervals.indexOf(obstacleMoveInterval), 1);
            return;   
        }

        i++;   // l'obstacle descend d'une ligne

        if (i > rowNumber) {
            // Il est sorti de la grille par le bas : on le supprime et on arrête sa minuterie
            obstacle.remove();
            clearInterval(obstacleMoveInterval);
            obstaclesIntervals.splice(obstaclesIntervals.indexOf(obstacleMoveInterval), 1);
        } else {
            // On trouve la ligne numéro i, puis la case de la colonne voulue dans cette ligne
            const RowObstacle = gameTable.querySelector(`tr:nth-child(${i})`);
            const cell = RowObstacle.querySelector(`th:nth-child(${column})`);
            cell.appendChild(obstacle);   // déplace l'obstacle dans cette case

            if (cell.querySelector("#boss")) {
                // Le boss est dans cette case : il absorbe l'obstacle (il est immortel)
                obstacle.dataset.dead = "1";
                obstacle.remove();
            } else if (i == rowNumber) {
                // L'obstacle est arrivé sur la dernière ligne : on vérifie s'il touche le joueur
                colisionDetection();
            }
        }
    }, interval);

    // On mémorise la minuterie pour pouvoir toutes les arrêter à la fin de la partie
    obstaclesIntervals.push(obstacleMoveInterval);
    return obstacle;   // renvoie l'élément (wallObstacle s'en sert pour ajouter la classe "wall")
}

// Vérifie les collisions entre le joueur, les obstacles et le boss
function colisionDetection() {
    // Pas de collision en dehors d'une partie (ex : flèches pressées dans le menu)
    if (state !== "playing") return;

    // Sécurité : si le boss et le joueur se retrouvaient dans la même case, c'est une défaite.
    // Normalement ça n'arrive plus : le boss et le joueur ne rentrent jamais dans la case de l'autre
    // (voir Player.moveLeft/moveRight et Boss.update).
    // Le sélecteur "th:has(#player):has(#boss)" = une case qui contient À LA FOIS le joueur et le boss
    if (lastRow.querySelector("th:has(#player):has(#boss)")) {
        player.touchedByBoss();
        return;                // on sort pour ne pas traiter aussi un éventuel obstacle
    }

    // Un obstacle touche le joueur : une case qui contient le joueur ET un obstacle
    if (lastRow.querySelector("th:has(#player):has(.obstacle)")) {
        player.loseLife();
    }
}

// Arrête la chute de tous les obstacles
function killObstacles() {
    // Parcourt la liste des minuteries et les arrête une par une
    for (let obstacleInterval of obstaclesIntervals) {
        clearInterval(obstacleInterval);
    }
    obstaclesIntervals = [];   // vide la liste
}

// Relance la partie depuis le début (bouton "Rejouer")
function restart() {
    endGame();   // arrête proprement la partie en cours
    play();      // en démarre une nouvelle
}

// Fin de partie : appelée quand le joueur n'a plus de vie
function gameOver() {
    state = "gameover";

    // Le son démarre immédiatement à la mort
    soundGameOver.currentTime = 0;
    soundGameOver.play();

    endGame();           // arrête toutes les minuteries

    // prompt() bloque tout le navigateur (son compris) tant que la boîte est ouverte.
    // On attend donc 400 ms pour laisser le son démarrer avant de l'afficher.
    // (augmenter la valeur si le son met du temps à se lancer)
    setTimeout(() => {
        // Si le joueur a cliqué sur "Rejouer" ou "Retour" pendant ce court délai,
        // l'état n'est plus "gameover" : on n'ouvre alors pas la boîte de dialogue
        if (state !== "gameover") return;

        addClassement();     // demande le nom du joueur et enregistre le score
        gotoMenu();          // retourne au menu principal
    }, 400);
}

// Arrête toutes les minuteries de la partie
function endGame() {
    clearInterval(gameInterval);
    clearInterval(bossInterval); // arrête aussi les déplacements du boss
    killObstacles();
}

// Demande le nom du joueur et ajoute son score au classement
function addClassement() {
    // prompt ouvre une boîte de dialogue avec un champ de texte ; "\n" = retour à la ligne
    let name = prompt("Your score is " + player.score + "\nPlease enter your name");
    // prompt renvoie null si on clique sur "Annuler" : on redemande tant que c'est le cas
    while (name == null) {
        name = prompt("Your score is " + player.score + "\nPlease enter your name");
    }
    classement.push([name, player.score]);   // ajoute le nom et le score à la fin de la liste
    // Tri décroissant : si t2[1] - t1[1] est positif, t2 passe avant t1 (meilleur score en premier)
    classement.sort((t1, t2) => t2[1] - t1[1]);
}

// Remplit la liste HTML du classement
function showClassement() {
    leaderboard.innerHTML = "";   // vide la liste avant de la reconstruire
    for (const elements of classement) {
        const rowScore = document.createElement("LI");   // un <li> par score
        // elements[0] = nom, elements[1] = score ; toString() convertit le nombre en texte
        rowScore.innerText = elements[0] + " : " + elements[1].toString();
        leaderboard.appendChild(rowScore);
    }
}

// ============================================================
//  SECTION 5 : NAVIGATION ENTRE LES ÉCRANS
//  "hidden" = true cache un élément, false l'affiche
// ============================================================

// Affiche l'écran de jeu et cache le menu
function gotoPlaymode() {
    document.getElementById("main-menu").hidden = true;
    document.getElementById("game-area").hidden = false;
}

// Retourne au menu principal
function gotoMenu() {
    if (state === "playing") {
        endGame();   // si une partie tourne encore, on l'arrête d'abord
    }
    state = "menu";
    document.getElementById("main-menu").hidden = false;
    document.getElementById("game-area").hidden = true;
    document.getElementById("leaderboard-menu").hidden = true;
}

// Affiche l'écran du classement
function gotoLeaderboard() {
    document.getElementById("main-menu").hidden = true;
    document.getElementById("leaderboard-menu").hidden = false;
  
    leaderboard.innerHTML = "";
    showClassement();   // reconstruit la liste avec les scores actuels
}
//fonction qui permet d'effectuer le changement d'images d'arrière plan selon la difficulté
function updateBackground(difficulty) {
    // Pour chacun des trois calques d'image de fond...
    for (const layer of document.getElementsByClassName("bg-layer")) {
        // toggle(classe, condition) : ajoute "active" si la condition est vraie, la retire sinon.
        // Condition : l'id du calque est "bg-" + la difficulté choisie (ex : "bg-easy")
        // Le CSS fait ensuite le fondu 
        layer.classList.toggle("active", layer.id === "bg-" + difficulty);
    }
}

// ============================================================
//  SECTION 6 : ÉVÉNEMENTS (réactions aux actions du joueur)
//  addEventListener("type", fonction) = "quand ça arrive, exécute cette fonction"
// ============================================================

// Événements
// Clic sur "Jouer" : affiche l'écran de jeu puis lance la partie
playButton.addEventListener("click", () => {
    gotoPlaymode();
    play();
});

replayButton.addEventListener("click", restart);                // clic sur "Rejouer"
leaderboardButton.addEventListener("click", gotoLeaderboard);   // clic sur "Classement"

// Branche chaque bouton "Retour" (il y en a deux) sur la fonction gotoMenu
for (const button of goBackButton) {
    button.addEventListener("click", gotoMenu);
}

// Écoute le clavier sur toute la page
document.addEventListener("keydown", function (event) {
    // Les flèches ne déplacent le joueur QUE pendant une partie.
    // Sans cette condition, "player" existe encore après une partie terminée
    // et le déplacement (et son son) se déclenchait dans le menu.
    if (state === "playing") {
        // event.code identifie la touche physique pressée
        if (event.code === "ArrowRight") {
            player.moveRight();
        }
        if (event.code === "ArrowLeft") {
            player.moveLeft();
        }
    }

    // Touche Entrée dans le menu : lance une partie comme le bouton "Jouer"
    if (state === "menu" && event.key === "Enter") {
        gotoPlaymode();
        play();
    }
});

// Quand on change la difficulté dans le menu : on met à jour le thème et le fond tout de suite
// ("change" se déclenche à chaque modification de la liste déroulante)
difficultySelect.addEventListener("change", function (event) {
    const difficulty = event.target.value;   // event.target = la liste déroulante ; .value = l'option choisie
    document.body.classList.remove("theme-easy", "theme-normal", "theme-hard");
    document.body.classList.add("theme-" + difficulty);   // ex : "theme-easy"
    updateBackground(difficulty); 
});
//Mettre à jour le fond selon la difficulté
// Au chargement de la page : applique le thème et le fond de la difficulté sélectionnée par défaut
document.body.classList.add("theme-" + difficultySelect.value)
updateBackground(difficultySelect.value);