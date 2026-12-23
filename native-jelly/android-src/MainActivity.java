package @APP_ID@;

import android.os.Bundle;
import android.view.View;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

// 全螢幕：狀態列、導覽列藏起來，從邊緣滑一下才會暫時出現。
// 為什麼：孩子在螢幕邊緣拉彈弓，會變成 Android 的「邊緣滑＝返回」手勢，玩到一半被丟回地圖。
//   導覽列藏著的時候，第一次邊緣滑只會叫出導覽列，第二次才是返回。
public class MainActivity extends BridgeActivity {
    private static final int SEA = 0xFF123A5E;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // 相機孔旁邊的留白（capacitor.config.json 的 adjustMarginsForEdgeToEdge）預設是白的：改成遊戲的深藍色（跟 theme-color 一樣）
        getWindow().getDecorView().setBackgroundColor(SEA);
        ((View) getBridge().getWebView().getParent()).setBackgroundColor(SEA);
        // 系統字體調大時 WebView 會把網頁的字一起放大，版面會擠壞：遊戲的字已經照孩子看得清楚的大小排好，固定 100%
        getBridge().getWebView().getSettings().setTextZoom(100);
        hideBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars();
    }

    private void hideBars() {
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }
}
