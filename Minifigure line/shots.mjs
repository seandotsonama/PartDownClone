const slow = [[16,19],[19,22.2],[33.5,37.5],[37.5,40],[45.5,49],[83.5,87.5]]
export function clockAt(t){
 return Math.round((t+slow.reduce((v,[a,b])=>v+Math.max(0,Math.min(t,b)-a),0))*1e6)/1e6
}
export function storyAt(seconds){
 let t=seconds
 for(let [a,b] of slow)t-=Math.max(0,Math.min(t-a,(b-a)*2))/2
 return Math.round(t*1e9)/1e9
}
export const duration=clockAt(99)
export const chapters=[[0,'Line layout'],[4,'A · Heads'],[19,'B · Torsos'],[29,'B · Arms & hands'],[49,'C · Leg sets'],[64,'Tote transfer'],[67,'D · Kitting'],[80,'D · Bagging'],[94,'Takeaway']]
for(const c of chapters)c[0]=clockAt(c[0])
export const shots=[
[0,'W','Minifigure kit production line','Three cells supply one packing line. Operators move each batch in a labeled tote.',[-150,-480,590],[-4620,-8100,6440],1.07],
[4,'A','Separate the blanks','A stepped bowl sends yellow heads into three curved lanes.',[-2390,0,991],[395,-768,706],1.14],
[7.5,'A','Pick up and turn','Stops locate the blanks. Three pins engage the blanks. The bar lifts clear, then turns all three faces toward the pads.',[-1760,0,1012],[275,-636,363],1.13],
[10.5,'A','Pick up ink','Pink pads touch the etched plate, lift clear and travel over the head fixtures.',[-1150,95,1062],[358,-501,342],1.13],
[13,'A','Print on the pins','The same three heads stay on the bar through both print strokes.',[-1150,0,1022],[88,-374,312],1.12],
[16,'A','Collect printed heads','The carrier sets three heads on the belt. The angled guide directs each head into the tote.',[-336,0,925],[265,-679,562],1.1],
[19,'B','Feed and lift two pairs','The bowl feeds two slotted tracks. Four holders engage the open bases and lift before turning.',[-2420,0,1028],[213,-592,348],1.04],
[22.2,'B','Print four torsos','The pad bank presses the straps onto the four exposed fronts. Printing and drying are condensed.',[-1990,0,1027],[419,-22,209],1.15],
[25,'B','Elevate and orient','Cleats carry decorated torsos uphill. A clear hose feeds the round orienter.',[-1250,0,1064],[536,-1080,683],1.16],
[29,'B','Find the neck mark','The jaws seat the torso. The nest turns until the blue reader locates the black square.',[-540,0,973],[65,-246,112],1.08],
[33.5,'B','Press both arms','The nest moves between the presses. Both slides retract before the body returns to the transfer rail.',[-190,0,954],[40,-509,214],1.25],
[37.5,'B','Singulate the hands','The leading hands follow the spiral into separate guides. Each stops on a swing pickup.',[209,-426,942],[86,-462,421],1.12],
[40,'B','Swing to the guides','Each pickup turns around a fixed pivot and hands its part to a guided jaw.',[209,-93,878],[91,-324,410],1.25],
[42.5,'B','Seat both stems','The guides steady the arms as the jaws push each stem up into its wrist.',[209,0,914],[68,-235,20],1.08],
[45.5,'B','Lift the finished pair','Twin jaws lift the bodies clear, turn them face up and place them on the belt. The guide directs both into the tote.',[306,64,986],[376,-701,617],1],
[49,'C','Separate the legs','Decorated legs drop beneath a clear cover. The rim rail separates them into a single file.',[-2510,0,1042],[588,-805,594],1.12],
[52,'C','Load the fixture','Separate tracks present a hip and two legs. The transfer head lowers all three into the fixture.',[-1032,99,987],[209,-574,306],1.28],
[56,'C','Seat the legs on the pivots','The top tool holds the hip. Opposing slides seat both legs before the fixture advances.',[-960,0,965],[37,-383,95],1.21],
[60,'C','Count one complete set','One hip and two seated legs count as one set. The station reference is 4 sets/s, or 14,400 sets/h.',[-857,-163,954],[366,-668,432],1.03],
[64,'W','Move batches by tote','Operators replenish the kit feeders. Bases and headpieces arrive separately.',[1144,-302,1394],[260,-822,7950],1.01],
[67,'D','Load the five feeders','One lane per item supplies the divided belt. Gates meter each drop into its assigned pocket.',[1500,-228,1842],[1004,-3070,2456],1.11],
[70,'D','Fill one pocket','A head, upper body, leg set, base and animal headpiece enter the same pocket in order.',[0,0,1851],[-136,497,691],1.22],
[78.4,'D','Verify all five items','The controller checks the pocket before release. A missing or duplicate item diverts the kit.',[3332,6,1832],[380,560,662],1.16],
[80,'E','Register the printed film','The roll pays out over guide rollers. Black edge marks register the print at the forming tube.',[4071,0,2081],[-909,-857,493],1.12],
[83.5,'E','Form the pouch','The web wraps around the forming tube. The jaws weld the bottom, then release the sealed film for drawdown.',[3900,0,941],[758,-1160,271],1.1],
[87.5,'E','Release the verified kit','The pocket empties down the chute. The cutaway shows the loose items clearing the jaws.',[3830,0,1502],[820,-971,562],1.07],
[91,'E','Seal and cut','Once the contents clear the seal, the jaws close across the top and the knife separates one pouch.',[3900,0,805],[690,-907,208],1.06],
[94,'E','Deliver one sealed kit','The takeaway carries the accepted pouch into the bin. Final assembly stays with the customer.',[4112,0,584],[501,-1010,857],1.04]
]
export function shotAt(t){return shots.findLastIndex(s=>s[0]<=t)}
export const names={W:'SYSTEM OVERVIEW',A:'CELL A    /    HEAD PRINTING',B:'CELL B    /    UPPER BODY',C:'CELL C    /    HIP & LEGS',D:'CELL D    /    KIT COLLECTION',E:'CELL D    /    FORM, FILL & SEAL'}
